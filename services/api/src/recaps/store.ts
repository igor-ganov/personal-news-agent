import {
  parseModelInstant,
  recapBrief,
  recapJobInputSchema,
  recapResultSchema,
  storedRecapSchemas,
  toArticleBlocks,
  type RecapJobInput,
  type RecapResultPayload,
} from "@pna/agent";
import {
  addMs,
  instantOf,
  RECAP_ANGLES,
  recapYear,
  type Instant,
  type Recap,
  type RecapEntry,
  type RecapList,
  type RecapMonth,
  type RecapSource,
} from "@pna/core";
import type { JobHandler } from "../coworker/tools.js";
import { randomId } from "../crypto.js";
import { deleteJob, enqueueJob, findLiveJob, type JobRow, type JobStore } from "../jobs/db.js";
import { readProfile } from "../feed/store.js";
import { checkRecap } from "./check.js";
import { nextRecap, recapTopics } from "./plan.js";

/** The task key of recap jobs: one live recap per account, so a long topic list never crowds the queue. */
export const RECAP_TASK_KEY = "recap";
/** RC-2: how long a topic whose recap failed waits before the next try. */
export const RETRY_AFTER_MS = 24 * 3_600_000;

interface RecapRow {
  id: string;
  topic_id: string;
  topic_title: string;
  angle: string;
  year: number;
  title: string;
  gist: string;
  article: string;
  timeline: string;
  sources: string;
  created_at: string;
}

const nowInstant = (): Instant => instantOf(Date.now());

/** Stored JSON read back through its schema; a damaged value reads as `fallback`. */
interface Reader<T> {
  safeParse(value: unknown): { success: true; data: T } | { success: false };
}

const stored = <T>(schema: Reader<T>, raw: string, fallback: T): T => {
  try {
    const parsed = schema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : fallback;
  } catch {
    return fallback;
  }
};

const inputOf = (raw: string): RecapJobInput | undefined => stored<RecapJobInput | undefined>(recapJobInputSchema, raw, undefined);

/* ------------------------------------------------------------------ queue -- */

const doneTopics = async (env: JobStore, accountId: string, year: number): Promise<Set<string>> => {
  const { results } = await env.DB.prepare("SELECT topic_id FROM recaps WHERE account_id = ? AND year = ?")
    .bind(accountId, year)
    .all<{ topic_id: string }>();
  return new Set((results ?? []).map((row) => row.topic_id));
};

const failedTopics = async (env: JobStore, accountId: string, year: number, now: Instant): Promise<Set<string>> => {
  const { results } = await env.DB.prepare(
    `SELECT input FROM jobs WHERE account_id = ? AND task_key = ? AND status = 'failed' AND finished_at > ?`,
  )
    .bind(accountId, RECAP_TASK_KEY, addMs(now, -RETRY_AFTER_MS))
    .all<{ input: string }>();
  return new Set(
    (results ?? []).flatMap((row) => {
      const input = inputOf(row.input);
      return input && input.year === year ? [input.topic.id] : [];
    }),
  );
};

/** RC-2: queues the account's next missing recap, unless one is live or none is missing. */
export const queueRecap = async (env: JobStore, accountId: string): Promise<JobRow | undefined> => {
  const now = nowInstant();
  const year = recapYear(now);
  const live = await findLiveJob(env, accountId, RECAP_TASK_KEY);
  // A job of the year that just ended, not started yet, would only hold up the new year's queue.
  if (live && live.status === "queued" && inputOf(live.input)?.year !== year) await deleteJob(env, accountId, live.id);
  else if (live) return live;
  const profile = await readProfile(env, accountId);
  if (!profile) return undefined;
  const input = nextRecap(profile, { done: await doneTopics(env, accountId, year), failed: await failedTopics(env, accountId, year, now) }, now);
  return input ? enqueueJob(env, { accountId, key: RECAP_TASK_KEY, kind: "recap", input, meta: {} }) : undefined;
};

/** The hourly tick: every account with a profile gets its next missing recap queued. Returns how many were new. */
export const queueDueRecaps = async (env: JobStore): Promise<number> => {
  const { results } = await env.DB.prepare("SELECT account_id FROM feed_profiles").all<{ account_id: string }>();
  const queued = await Promise.all(
    (results ?? []).map(async (row) => {
      const before = await findLiveJob(env, row.account_id, RECAP_TASK_KEY);
      const after = await queueRecap(env, row.account_id).catch(() => undefined);
      return after && after.id !== before?.id ? after : undefined;
    }),
  );
  return queued.filter((job) => job !== undefined).length;
};

/* ----------------------------------------------------------------- accept -- */

const sourcesOf = (raw: RecapResultPayload["sources"]): RecapSource[] =>
  raw.map((source) => {
    const publishedAt = parseModelInstant(source.published_at);
    return { title: source.title.trim(), url: source.url.trim(), ...(publishedAt ? { publishedAt } : {}) };
  });

/** The coworker's recap job: briefed from the stored input, accepted only when it passes RC-6. */
export const recapHandler = (env: JobStore): JobHandler => ({
  brief: (row) => {
    const input = inputOf(row.input);
    return input ? { ...recapBrief(input) } : undefined;
  },
  accept: async (row, raw) => {
    const input = inputOf(row.input);
    if (!input) return { ok: false, problems: "The job is damaged; call fail_job." };
    const parsed = recapResultSchema.safeParse(raw);
    if (!parsed.success)
      return { ok: false, problems: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
    const problems = checkRecap(input, parsed.data);
    if (problems.length > 0) return { ok: false, problems: problems.map((p, i) => `${i + 1}) ${p}`).join("\n") };

    const result = parsed.data;
    const timeline: RecapMonth[] = result.timeline.map((entry) => ({ month: entry.month, text: entry.text.trim() }));
    await env.DB.prepare(
      `INSERT INTO recaps (id, account_id, topic_id, topic_title, angle, year, title, gist, article, timeline, sources, job_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(account_id, topic_id, year) DO NOTHING`,
    )
      .bind(
        randomId(), row.account_id, input.topic.id, input.topic.title, input.angle, input.year, result.title.trim(),
        result.gist.trim(), JSON.stringify(result.article), JSON.stringify(timeline), JSON.stringify(result.sources),
        row.id, nowInstant(),
      )
      .run();
    return { ok: true, value: { topicId: input.topic.id, year: input.year } };
  },
  // RC-3: the next topic is queued at once, so one coworker round can write them one after another.
  done: async (row) => {
    await queueRecap(env, row.account_id).catch(() => undefined);
  },
});

/* ------------------------------------------------------------------- read -- */

/* Stored as the checked model result and read back through the same schemas. */
const { article: ARTICLE, timeline: TIMELINE, sources: SOURCES } = storedRecapSchemas;

const recapOf = (row: RecapRow): Recap => ({
  id: row.id,
  topicId: row.topic_id,
  topicTitle: row.topic_title,
  angle: RECAP_ANGLES.find((angle) => angle === row.angle) ?? "news",
  year: Number(row.year),
  title: row.title,
  gist: row.gist,
  article: toArticleBlocks(stored(ARTICLE, row.article, [])),
  timeline: stored(TIMELINE, row.timeline, []),
  sources: sourcesOf(stored(SOURCES, row.sources, [])),
  writtenAt: instantOf(row.created_at),
});

const readyEntry = (row: RecapRow): RecapEntry => ({
  topicId: row.topic_id,
  topicTitle: row.topic_title,
  year: Number(row.year),
  status: "ready",
  id: row.id,
  title: row.title,
  gist: row.gist,
  writtenAt: instantOf(row.created_at),
});

/** The topic the coworker is writing now: its job runs under a live lease, for this year. */
const writingTopic = (live: JobRow, year: number, now: Instant): string | undefined => {
  const input = inputOf(live.input);
  const held = live.status === "running" && Boolean(live.lease_until) && String(live.lease_until) > now;
  return held && input?.year === year ? input.topic.id : undefined;
};

/**
 * RC-8: the profile's topics in its order, each ready, being written or
 * waiting, then recaps of the year whose topic has since left the profile.
 */
export const listRecaps = async (env: JobStore, accountId: string): Promise<RecapList> => {
  const now = nowInstant();
  const year = recapYear(now);
  const { results } = await env.DB.prepare(
    "SELECT id, topic_id, topic_title, angle, year, title, gist, article, timeline, sources, created_at FROM recaps WHERE account_id = ? AND year = ? ORDER BY created_at",
  )
    .bind(accountId, year)
    .all<RecapRow>();
  const ready = new Map((results ?? []).map((row) => [row.topic_id, row]));
  const profile = await readProfile(env, accountId);
  const live = await findLiveJob(env, accountId, RECAP_TASK_KEY);
  const writing = live ? writingTopic(live, year, now) : undefined;
  const failed = await failedTopics(env, accountId, year, now);
  const topics = profile ? recapTopics(profile) : [];
  const listed = new Set(topics.map(({ topic }) => topic.id));
  const statusOf = (topicId: string): RecapEntry["status"] =>
    topicId === writing ? "writing" : failed.has(topicId) ? "failed" : "queued";
  const entries = topics.map(({ topic }): RecapEntry => {
    const row = ready.get(topic.id);
    // A listed topic goes by its current name, even when its recap was written under an older one.
    return row ? { ...readyEntry(row), topicTitle: topic.title } : { topicId: topic.id, topicTitle: topic.title, year, status: statusOf(topic.id) };
  });
  const orphans = (results ?? []).filter((row) => !listed.has(row.topic_id)).map(readyEntry);
  return { year, recaps: [...entries, ...orphans] };
};

export const findRecap = async (env: JobStore, accountId: string, id: string): Promise<Recap | undefined> => {
  const row = await env.DB.prepare("SELECT * FROM recaps WHERE account_id = ? AND id = ?").bind(accountId, id).first<RecapRow>();
  return row ? recapOf(row) : undefined;
};

/** Every recap of the year, for the quality report. */
export const recapsOfYear = async (env: JobStore, year: number): Promise<(Recap & { readonly accountId: string })[]> => {
  const { results } = await env.DB.prepare("SELECT * FROM recaps WHERE year = ? ORDER BY created_at DESC LIMIT 200")
    .bind(year)
    .all<RecapRow & { account_id: string }>();
  return (results ?? []).map((row) => ({ ...recapOf(row), accountId: row.account_id }));
};
