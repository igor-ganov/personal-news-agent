import { acceptResult, attachPosters, briefOf, type PosterFinder } from "@pna/agent";
import { STARTED_PROGRESS, type DigestDraft } from "@pna/core";
import {
  claimNextForCoworker,
  completeJob,
  failJob,
  heldJob,
  leaseProgress,
  type JobRow,
  type JobStore,
} from "../jobs/db.js";
import { parseRequest } from "../jobs/runner.js";

/** What one tool call answers: text for the model, and whether it is a refusal. */
export interface ToolAnswer {
  readonly text: string;
  readonly isError?: boolean;
}

/** How a kind of job is briefed and how its answer is accepted. */
export interface JobHandler {
  readonly brief: (row: JobRow) => Record<string, unknown> | undefined;
  /** The result to store, or the list of problems to send back. */
  readonly accept: (row: JobRow, payload: unknown) => Promise<{ ok: true; value: unknown } | { ok: false; problems: string }>;
  /** Runs once the job ended, accepted or failed, e.g. to queue the work that follows it. */
  readonly done?: (row: JobRow) => Promise<void>;
}

export interface ToolDeps {
  readonly store: JobStore;
  readonly findPoster: PosterFinder;
  /** Handlers beyond the generation kinds, keyed by job kind (the feed adds one). */
  readonly handlers?: Readonly<Record<string, JobHandler>>;
}

export interface CoworkerTool {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Record<string, unknown>;
  readonly run: (deps: ToolDeps, args: Record<string, unknown>) => Promise<ToolAnswer>;
}

const json = (value: unknown): ToolAnswer => ({ text: JSON.stringify(value) });
const refuse = (text: string): ToolAnswer => ({ text, isError: true });
const stringArg = (args: Record<string, unknown>, name: string): string => {
  const value = args[name];
  return typeof value === "string" ? value.trim() : "";
};

const isDigestDraft = (value: unknown): value is DigestDraft =>
  typeof value === "object" && value !== null && "sections" in value && Array.isArray(value.sections);

/** Digests get the pictures of the pages they retell, as on the API path. */
const FINISH: Readonly<Record<string, (value: unknown, find: PosterFinder) => Promise<unknown>>> = {
  digest: (value, find) => (isDigestDraft(value) ? attachPosters(value, find) : Promise.resolve(value)),
};

/**
 * The generation kinds: the brief and the schema come from the shared call
 * table, so a coworker answer is checked exactly like a model's tool call.
 */
const generationHandler = (find: PosterFinder): JobHandler => ({
  brief: (row) => {
    const request = parseRequest(row);
    return request ? { ...briefOf(request) } : undefined;
  },
  accept: async (row, payload) => {
    const request = parseRequest(row);
    if (!request) return { ok: false, problems: "The job is damaged; call fail_job." };
    const result = acceptResult(request, payload);
    if (!result.ok) return { ok: false, problems: result.error.message };
    const finish = FINISH[row.kind];
    return { ok: true, value: finish ? await finish(result.value, find) : result.value };
  },
});

const handlerOf = (deps: ToolDeps, kind: string): JobHandler =>
  deps.handlers?.[kind] ?? generationHandler(deps.findPoster);

const JOB_ID = { job_id: { type: "string", description: "The id next_job returned." } };

const NEXT_JOB: CoworkerTool = {
  name: "next_job",
  description:
    "Claims the next queued job and returns its instructions, the JSON Schema its result must match and the search budget. " +
    "You hold the job for 45 minutes; report_progress extends that. Returns no job when the queue is empty: then stop. " +
    "Feed jobs come first; pass kind (e.g. \"recap\") to take only jobs of that kind.",
  inputSchema: {
    type: "object",
    properties: { kind: { type: "string", description: "Take only jobs of this kind, e.g. \"feed\" or \"recap\"." } },
    additionalProperties: false,
  },
  run: async (deps, args) => {
    const row = await claimNextForCoworker(deps.store, stringArg(args, "kind") || undefined);
    if (!row) return json({ message: "No jobs are waiting. Stop here." });
    const brief = handlerOf(deps, row.kind).brief(row);
    if (!brief) {
      await failJob(deps.store, row.id, { kind: "invalid-output", message: "Задание повреждено и не может быть выполнено" }, false);
      return json({ message: `Job ${row.id} was damaged and has been failed; call next_job again.` });
    }
    return json({ job: { id: row.id, kind: row.kind, attempt: row.attempts, ...brief } });
  },
};

const REPORT_PROGRESS: CoworkerTool = {
  name: "report_progress",
  description: "Tells the owner what you are doing on a job (one short line, in Russian) and extends your hold on it.",
  inputSchema: {
    type: "object",
    properties: { ...JOB_ID, note: { type: "string", description: "What you are doing, e.g. «Читаю источники по Генуе»." } },
    required: ["job_id", "note"],
    additionalProperties: false,
  },
  run: async (deps, args) => {
    const row = await heldJob(deps.store, stringArg(args, "job_id"));
    if (!row) return refuse("You do not hold this job (finished, failed or lease expired). Call next_job.");
    await leaseProgress(deps.store, row.id, { ...STARTED_PROGRESS, stage: "writing", item: stringArg(args, "note").slice(0, 200) });
    return json({ ok: true });
  },
};

const SUBMIT_RESULT: CoworkerTool = {
  name: "submit_result",
  description:
    "Submits the finished result of a job. It must match output_schema and the job's rules. A refusal lists every problem: " +
    "fix them all and submit again (at most 3 times), or call fail_job.",
  inputSchema: {
    type: "object",
    properties: { ...JOB_ID, result: { type: "object", description: "The result, matching output_schema." } },
    required: ["job_id", "result"],
    additionalProperties: false,
  },
  run: async (deps, args) => {
    const row = await heldJob(deps.store, stringArg(args, "job_id"));
    if (!row) return refuse("You do not hold this job (finished, failed or lease expired). Call next_job.");
    const accepted = await handlerOf(deps, row.kind).accept(row, args["result"]);
    if (!accepted.ok) {
      await leaseProgress(deps.store, row.id, { ...STARTED_PROGRESS, stage: "fixing", item: "Исправляю замечания сервера" });
      return refuse(`Refused. Fix every problem and submit again: ${accepted.problems}`);
    }
    await completeJob(deps.store, row.id, accepted.value);
    await handlerOf(deps, row.kind).done?.(row);
    return json({ ok: true, message: "Accepted. Call next_job for more work." });
  },
};

const FAIL_JOB: CoworkerTool = {
  name: "fail_job",
  description: "Ends a job you cannot do. The reason (in Russian, one sentence) is shown to the owner.",
  inputSchema: {
    type: "object",
    properties: { ...JOB_ID, reason: { type: "string" } },
    required: ["job_id", "reason"],
    additionalProperties: false,
  },
  run: async (deps, args) => {
    const row = await heldJob(deps.store, stringArg(args, "job_id"));
    if (!row) return refuse("You do not hold this job. Call next_job.");
    await failJob(deps.store, row.id, { kind: "coworker", message: stringArg(args, "reason").slice(0, 500) || "Коворкер не смог выполнить задание" }, false);
    await handlerOf(deps, row.kind).done?.(row);
    return json({ ok: true });
  },
};

export const JOB_TOOLS: readonly CoworkerTool[] = [NEXT_JOB, REPORT_PROGRESS, SUBMIT_RESULT, FAIL_JOB];
