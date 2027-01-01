import {
  createAnthropicProvider,
  isAgentJobKind,
  isRetryable,
  runAgentJob,
  type AgentJobRequest,
  createMockProvider,
  findPoster,
  withPosters,
  type ContentProvider,
  type ProgressListener,
  type ProviderError,
} from "@pna/agent";
import type { GenerationProgress } from "@pna/core";
import type { Env } from "../env.js";
import {
  claimJob,
  completeJob,
  failJob,
  HEARTBEAT_EVERY_MS,
  pendingJobs,
  providerCredentials,
  saveProgress,
  touchJob,
  type JobRow,
  type JobStore,
  type ProviderCredentials,
} from "./db.js";

/**
 * How many jobs one cron invocation takes on.
 *
 * Waiting on the network is free, but assembling a streamed answer is not, and
 * every job in the invocation draws on the same CPU budget. Two keeps a tick
 * well inside it; the next minute's tick takes the rest of the queue.
 */
export const JOBS_PER_TICK = 2;

/** What the runner needs from the world beyond the job table. */
export interface RunnerDeps {
  readonly credentials: (accountId: string) => Promise<ProviderCredentials | undefined>;
  readonly provider: (credentials: ProviderCredentials) => ContentProvider;
  /** Observes each successful claim — a seam for tests and logging. */
  readonly onClaim?: (id: string) => void;
}

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

export const parseRequest = (row: JobRow): AgentJobRequest | undefined => {
  if (!isAgentJobKind(row.kind)) return undefined;
  try {
    const input: unknown = JSON.parse(row.input);
    if (typeof input !== "object" || input === null) return undefined;
    // The one place JSON meets the typed union. The pairing of kind and input
    // was checked by the app that built the row and cannot be re-proved here
    // without a second copy of every prompt schema; a wrong pairing surfaces as
    // a failed job for the account that submitted it, and nothing else.
    return { kind: row.kind, input } as AgentJobRequest;
  } catch {
    return undefined;
  }
};

const NO_CREDENTIALS: ProviderError = {
  kind: "auth",
  message: "На сервере нет ключа API — задайте его в настройках приложения",
};

const BAD_REQUEST: ProviderError = {
  kind: "invalid-output",
  message: "Задание повреждено и не может быть выполнено",
};

/**
 * Keeps a job's heartbeat going for as long as `work` is pending.
 *
 * The beat is what tells the sweep this invocation is alive. When the isolate
 * dies, so does the timer, the stamp goes stale, and the job is retried or
 * reported within minutes rather than after a fixed quarter of an hour.
 */
const withHeartbeat = async <T>(store: JobStore, id: string, work: () => Promise<T>): Promise<T> => {
  const timer = setInterval(() => void touchJob(store, id).catch(() => undefined), HEARTBEAT_EVERY_MS);
  try {
    return await work();
  } finally {
    clearInterval(timer);
  }
};

/** How often the latest progress is written while the model streams. */
export const PROGRESS_EVERY_MS = 2_000;

/**
 * Hands `work` a listener and writes the latest progress it heard every couple
 * of seconds — never per stream event, which would be a write per token.
 */
const withProgress = async <T>(
  store: JobStore,
  id: string,
  work: (report: ProgressListener) => Promise<T>,
): Promise<T> => {
  let latest: GenerationProgress | undefined;
  let written: GenerationProgress | undefined;
  const flush = (): void => {
    if (!latest || latest === written) return;
    written = latest;
    void saveProgress(store, id, latest).catch(() => undefined);
  };
  const timer = setInterval(flush, PROGRESS_EVERY_MS);
  try {
    return await work((progress) => {
      latest = progress;
    });
  } finally {
    clearInterval(timer);
  }
};

const generate = async (
  store: JobStore,
  row: JobRow,
  request: AgentJobRequest,
  provider: ContentProvider,
): Promise<void> => {
  try {
    const result = await withHeartbeat(store, row.id, () =>
      withProgress(store, row.id, (onProgress) => runAgentJob(provider, request, { onProgress })),
    );
    if (result.ok) await completeJob(store, row.id, result.value);
    else await failJob(store, row.id, result.error, isRetryable(result.error));
  } catch (error) {
    // Anything the provider did not turn into a Result — a runtime fault here,
    // not a refusal — is worth one more attempt before the user hears about it.
    await failJob(store, row.id, { kind: "unknown", message: messageOf(error) }, true);
  }
};

/**
 * The job runner over a store and its dependencies.
 *
 * Claiming comes first and is atomic, so a job picked up by two invocations is
 * still generated once. Everything after that ends in exactly one write:
 * a result, a retry, or a failure the app can show.
 */
export const createRunner = (store: JobStore, deps: RunnerDeps) => {
  const runJob = async (row: JobRow): Promise<void> => {
    if (!(await claimJob(store, row.id))) return;
    deps.onClaim?.(row.id);

    const request = parseRequest(row);
    if (!request) return failJob(store, row.id, BAD_REQUEST, false);

    const credentials = await deps.credentials(row.account_id);
    if (!credentials) return failJob(store, row.id, NO_CREDENTIALS, false);

    return generate(store, row, request, deps.provider(credentials));
  };

  /**
   * Picks up whatever nobody is running. Jobs in one tick run side by side:
   * they are mostly network waits, and serialising them would spend the
   * invocation on the queue rather than on the work.
   */
  const runPending = async (limit = JOBS_PER_TICK): Promise<void> => {
    const rows = await pendingJobs(store, limit);
    await Promise.all(rows.map(runJob));
  };

  return { runJob, runPending } as const;
};

/** Posters come from the source pages themselves, which only the server can read. */
const anthropicProvider = (credentials: ProviderCredentials): ContentProvider =>
  withPosters(
    createAnthropicProvider({
      apiKey: credentials.apiKey,
      ...(credentials.model ? { model: credentials.model } : {}),
    }),
    findPoster((input, init) => fetch(input, init)),
  );

/**
 * The production wiring: the account's stored key, the Anthropic provider.
 * `GENERATOR=mock` swaps in the offline provider — set only by the end-to-end
 * run, which has no key and must not spend money.
 */
export const runnerDeps = (env: Env): RunnerDeps => ({
  credentials: async (accountId) =>
    env.GENERATOR === "mock"
      ? { apiKey: "", model: "" }
      : ((await providerCredentials(env, accountId)) ?? undefined),
  provider: env.GENERATOR === "mock" ? () => createMockProvider() : anthropicProvider,
});

/**
 * Runs the queue from the cron. This is the one place generation happens: the
 * request that creates a job cannot run it, because `ctx.waitUntil` is cut off
 * thirty seconds after the response.
 */
export const runPending = (env: Env, limit = tickSize(env)): Promise<void> =>
  cronRunsJobs(env) ? createRunner(env, runnerDeps(env)).runPending(limit) : Promise.resolve();

/** CW-3: with the coworker engine the cron never calls a model; the jobs wait for /mcp. */
export const cronRunsJobs = (env: Pick<Env, "GENERATOR">): boolean => env.GENERATOR !== "coworker";

/**
 * How many jobs a tick takes. `JOBS_PER_TICK` overrides it only where CPU is
 * not metered — the end-to-end run, whose one triggered tick must drain the
 * queue that parallel specs fill.
 */
const tickSize = (env: Env): number => {
  const configured = Number(env.JOBS_PER_TICK);
  return Number.isInteger(configured) && configured > 0 ? configured : JOBS_PER_TICK;
};
