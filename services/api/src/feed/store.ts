import { feedBrief, feedResultSchema, parseModelInstant, toArticleBlocks, type FeedJobInput, type PosterFinder } from "@pna/agent";
import {
  addMs,
  instantOf,
  isBefore,
  storyKey,
  type FeedItem,
  type FeedKind,
  type FeedProfile,
  type FeedStatus,
  type FeedTerm,
  type Instant,
} from "@pna/core";
import { randomId } from "../crypto.js";
import { enqueueJob, findLiveJob, type JobRow, type JobStore } from "../jobs/db.js";
import type { JobHandler } from "../coworker/tools.js";
import { checkFeed } from "./check.js";
import { planFeed, type FeedHistoryItem } from "./plan.js";

/** The task key of the feed job: one live feed run per account, on any device. */
export const FEED_TASK_KEY = "feed";
/** FD-2: how old the last run may get before the server orders the next one by itself. */
export const DEFAULT_FEED_EVERY_HOURS = 12;
const HISTORY_LIMIT = 1_000;
const PAGE_LIMIT = 200;

interface FeedItemRow {
  id: string;
  kind: string;
  topic_id: string;
  topic_title: string;
  title: string;
  url: string;
  url_key: string;
  source_title: string;
  published_at: string | null;
  gist: string;
  article: string;
  format: string | null;
  concepts: string;
  builds_on: string;
  sources: string;
  image_url: string | null;
  added_at: string;
  note: string;
  terms: string;
  lead: number;
}

interface FeedRunRow {
  id: string;
  window_to: string;
  status: string;
  created_at: string;
  finished_at: string | null;
}

/** The job input as stored: the plan plus the run it belongs to. */
export interface FeedJobPayload {
  readonly runId: string;
  readonly plan: FeedJobInput;
}

const nowInstant = (): Instant => instantOf(Date.now());

/** Stored terms are ours, yet a damaged row reads as none rather than failing the page. */
const termsOf = (raw: string): FeedTerm[] => {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.flatMap((one: unknown) =>
          typeof one === "object" && one !== null && "term" in one && "explanation" in one
            ? [{ term: String(one.term), explanation: String(one.explanation) }]
            : [],
        )
      : [];
  } catch {
    return [];
  }
};

const strings = (raw: string): string[] => {
  const parsed: unknown = JSON.parse(raw);
  return Array.isArray(parsed) ? parsed.filter((one): one is string => typeof one === "string") : [];
};

/* ----------------------------------------------------------------- profile -- */

export const saveProfile = async (env: JobStore, accountId: string, profile: FeedProfile): Promise<void> => {
  await env.DB.prepare(
    `INSERT INTO feed_profiles (account_id, body, updated_at) VALUES (?1, ?2, ?3)
     ON CONFLICT(account_id) DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at`,
  )
    .bind(accountId, JSON.stringify(profile), nowInstant())
    .run();
};

export const readProfile = async (env: JobStore, accountId: string): Promise<FeedProfile | undefined> => {
  const row = await env.DB.prepare("SELECT body FROM feed_profiles WHERE account_id = ?").bind(accountId).first<{ body: string }>();
  return row ? JSON.parse(row.body) : undefined;
};

/* ----------------------------------------------------------------- history -- */

const lastFinishedRun = (env: JobStore, accountId: string): Promise<FeedRunRow | null> =>
  env.DB.prepare(
    "SELECT * FROM feed_runs WHERE account_id = ? AND status = 'done' ORDER BY finished_at DESC LIMIT 1",
  )
    .bind(accountId)
    .first<FeedRunRow>();

const historyItems = async (env: JobStore, accountId: string): Promise<FeedHistoryItem[]> => {
  const { results } = await env.DB.prepare(
    `SELECT kind, topic_id, url_key, concepts, title, added_at FROM feed_items
     WHERE account_id = ? ORDER BY added_at DESC LIMIT ?`,
  )
    .bind(accountId, HISTORY_LIMIT)
    .all<Pick<FeedItemRow, "kind" | "topic_id" | "url_key" | "concepts" | "title" | "added_at">>();
  return (results ?? []).map((row) => ({
    kind: row.kind === "learning" ? "learning" : "news",
    topicId: row.topic_id,
    urlKey: row.url_key,
    concepts: strings(row.concepts),
    title: row.title,
    addedAt: instantOf(row.added_at),
  }));
};

/* ------------------------------------------------------------------ queue -- */

/**
 * FD-2: orders a feed run for one account, unless one is live, or — when not
 * forced — the last finished run is younger than `everyHours`.
 */
export const queueFeed = async (
  env: JobStore,
  accountId: string,
  options: { readonly force: boolean; readonly everyHours: number },
): Promise<JobRow | undefined> => {
  const live = await findLiveJob(env, accountId, FEED_TASK_KEY);
  if (live) return live;
  const profile = await readProfile(env, accountId);
  if (!profile || profile.news.length + profile.learning.length === 0) return undefined;
  const now = nowInstant();
  const last = await lastFinishedRun(env, accountId);
  const due = !last?.finished_at || !isBefore(addMs(now, -options.everyHours * 3_600_000), instantOf(last.finished_at));
  if (!options.force && !due) return undefined;
  const plan = planFeed(profile, { ...(last ? { lastWindowTo: instantOf(last.window_to) } : {}), items: await historyItems(env, accountId) }, now);
  const runId = randomId();
  const payload: FeedJobPayload = { runId, plan };
  const job = await enqueueJob(env, { accountId, key: FEED_TASK_KEY, kind: "feed", input: payload, meta: {} });
  await env.DB.prepare(
    `INSERT INTO feed_runs (id, account_id, job_id, window_from, window_to, status, created_at)
     VALUES (?, ?, ?, ?, ?, 'queued', ?)`,
  )
    .bind(runId, accountId, job.id, plan.window.from, plan.window.to, now)
    .run();
  return job;
};

/** The hourly tick: every account with a profile whose feed is due gets a run. */
export const queueDueFeeds = async (env: JobStore, everyHours: number): Promise<number> => {
  const { results } = await env.DB.prepare("SELECT account_id FROM feed_profiles").all<{ account_id: string }>();
  const queued = await Promise.all(
    (results ?? []).map((row) => queueFeed(env, row.account_id, { force: false, everyHours }).catch(() => undefined)),
  );
  return queued.filter((job) => job !== undefined).length;
};

/* ----------------------------------------------------------------- accept -- */

/*
 * The input was written by queueFeed above and never left the database, so its
 * shape is ours; the check only guards against a damaged row.
 */
const payloadOf = (row: JobRow): FeedJobPayload | undefined => {
  try {
    const parsed: unknown = JSON.parse(row.input);
    return typeof parsed === "object" && parsed !== null && "runId" in parsed && "plan" in parsed
      ? (parsed as FeedJobPayload)
      : undefined;
  } catch {
    return undefined;
  }
};

const insertItem = (env: JobStore, accountId: string, runId: string, now: Instant) =>
  async (item: Omit<FeedItem, "id" | "addedAt">): Promise<void> => {
    await env.DB.prepare(
      `INSERT OR IGNORE INTO feed_items (id, account_id, run_id, kind, topic_id, topic_title, title, url, url_key,
         source_title, published_at, gist, article, format, concepts, builds_on, sources, image_url, added_at,
         note, terms, lead)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        randomId(), accountId, runId, item.kind, item.topicId, item.topicTitle, item.title, item.url,
        item.url ? storyKey(item.url) : "", item.sourceTitle, item.publishedAt ?? null, item.gist,
        JSON.stringify(item.article), item.format ?? null, JSON.stringify(item.concepts), JSON.stringify(item.buildsOn),
        JSON.stringify(item.sources), item.imageUrl ?? null, now,
        item.note ?? "", JSON.stringify(item.terms ?? []), item.lead ? 1 : 0,
      )
      .run();
  };

/** The coworker's feed job: briefed from the stored plan, accepted only when it passes FD-4. */
export const feedHandler = (env: JobStore, findPoster: PosterFinder): JobHandler => ({
  brief: (row) => {
    const payload = payloadOf(row);
    return payload ? { ...feedBrief(payload.plan) } : undefined;
  },
  accept: async (row, raw) => {
    const payload = payloadOf(row);
    if (!payload) return { ok: false, problems: "The job is damaged; call fail_job." };
    const parsed = feedResultSchema.safeParse(raw);
    if (!parsed.success)
      return { ok: false, problems: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
    const problems = checkFeed(payload.plan, parsed.data);
    if (problems.length > 0) return { ok: false, problems: problems.map((p, i) => `${i + 1}) ${p}`).join("\n") };

    const titles = new Map([...payload.plan.news.map((n) => n.topic), ...payload.plan.learning.map((t) => t.topic)].map((t) => [t.id, t.title]));
    const now = nowInstant();
    const lead = parsed.data.lead.trim();
    type Margin = { note: string; terms: readonly FeedTerm[] };
    const margins = (item: Margin): Pick<FeedItem, "note" | "terms"> => {
      const terms = item.terms.map((t) => ({ term: t.term.trim(), explanation: t.explanation.trim() }));
      return { ...(item.note.trim() ? { note: item.note.trim() } : {}), ...(terms.length > 0 ? { terms } : {}) };
    };
    const poster = async (url: string): Promise<string | undefined> => (url ? (await findPoster(url)) || undefined : undefined);
    const news = await Promise.all(
      parsed.data.news.map(async (item): Promise<Omit<FeedItem, "id" | "addedAt">> => {
        const imageUrl = await poster(item.url);
        const publishedAt = parseModelInstant(item.published_at) ?? undefined;
        return {
          kind: "news", topicId: item.topic_id, topicTitle: titles.get(item.topic_id) ?? item.topic_id, title: item.title.trim(),
          url: item.url.trim(), sourceTitle: item.source_title.trim(), gist: item.gist.trim(), article: toArticleBlocks(item.article),
          concepts: [], buildsOn: [], sources: [], ...(publishedAt ? { publishedAt } : {}), ...(imageUrl ? { imageUrl } : {}),
          ...margins(item), ...(lead !== "" && item.url.trim() === lead ? { lead: true as const } : {}),
        };
      }),
    );
    const learning = await Promise.all(
      parsed.data.learning.map(async (item): Promise<Omit<FeedItem, "id" | "addedAt">> => {
        const imageUrl = await poster(item.url);
        return {
          kind: "learning", topicId: item.track_id, topicTitle: titles.get(item.track_id) ?? item.track_id, title: item.title.trim(),
          url: item.url.trim(), sourceTitle: item.source_title.trim(), gist: item.gist.trim(), article: toArticleBlocks(item.article),
          format: item.format, concepts: item.concepts.map((c) => c.trim()).filter(Boolean),
          buildsOn: item.builds_on.map((c) => c.trim()).filter(Boolean), sources: item.sources,
          ...(imageUrl ? { imageUrl } : {}), ...margins(item),
        };
      }),
    );
    const insert = insertItem(env, row.account_id, payload.runId, now);
    for (const item of [...news, ...learning]) await insert(item);
    await env.DB.prepare(
      `UPDATE feed_runs SET status = 'done', news_count = ?, learning_count = ?, gaps = ?, finished_at = ? WHERE id = ?`,
    )
      .bind(news.length, learning.length, JSON.stringify(parsed.data.gaps), now, payload.runId)
      .run();
    return { ok: true, value: { runId: payload.runId, news: news.length, learning: learning.length, gaps: parsed.data.gaps } };
  },
});

/* ------------------------------------------------------------------- read -- */

export interface FeedQuery {
  readonly kind?: FeedKind;
  readonly topic?: string;
  /** Items added at or after this instant. */
  readonly since?: Instant;
  /** Items added before this instant (the next page). */
  readonly before?: Instant;
}

const itemOf = (row: FeedItemRow): FeedItem => {
  const publishedAt = row.published_at ? instantOf(row.published_at) : undefined;
  const terms = termsOf(row.terms ?? "[]");
  return {
    id: row.id,
    kind: row.kind === "learning" ? "learning" : "news",
    topicId: row.topic_id,
    topicTitle: row.topic_title,
    title: row.title,
    url: row.url,
    sourceTitle: row.source_title,
    gist: row.gist,
    article: JSON.parse(row.article),
    concepts: strings(row.concepts),
    buildsOn: strings(row.builds_on),
    sources: JSON.parse(row.sources),
    addedAt: instantOf(row.added_at),
    ...(publishedAt ? { publishedAt } : {}),
    ...(row.format === "article" || row.format === "compilation" ? { format: row.format } : {}),
    ...(row.image_url ? { imageUrl: row.image_url } : {}),
    ...(row.note ? { note: row.note } : {}),
    ...(terms.length > 0 ? { terms } : {}),
    ...(row.lead ? { lead: true as const } : {}),
  };
};

/** FD-5: the account's feed, newest first. Within one run, news and learning alternate by the client. */
export const listFeed = async (env: JobStore, accountId: string, query: FeedQuery): Promise<FeedItem[]> => {
  const { results } = await env.DB.prepare(
    `SELECT * FROM feed_items WHERE account_id = ?1
       AND (?2 IS NULL OR kind = ?2) AND (?3 IS NULL OR topic_id = ?3)
       AND (?4 IS NULL OR added_at >= ?4) AND (?5 IS NULL OR added_at < ?5)
     ORDER BY added_at DESC, COALESCE(published_at, '') DESC LIMIT ?6`,
  )
    .bind(accountId, query.kind ?? null, query.topic ?? null, query.since ?? null, query.before ?? null, PAGE_LIMIT)
    .all<FeedItemRow>();
  return (results ?? []).map(itemOf);
};

export const findFeedItem = async (env: JobStore, accountId: string, id: string): Promise<FeedItem | undefined> => {
  const row = await env.DB.prepare("SELECT * FROM feed_items WHERE account_id = ? AND id = ?").bind(accountId, id).first<FeedItemRow>();
  return row ? itemOf(row) : undefined;
};

/** FD-8: when the last run finished, when the next is due, and whether one is waiting. */
export const feedStatus = async (env: JobStore, accountId: string, everyHours: number): Promise<FeedStatus> => {
  const last = await lastFinishedRun(env, accountId);
  const live = await findLiveJob(env, accountId, FEED_TASK_KEY);
  const lastRunAt = last?.finished_at ? instantOf(last.finished_at) : undefined;
  const runs = await env.DB.prepare("SELECT COUNT(*) AS n FROM feed_runs WHERE account_id = ? AND status = 'done'")
    .bind(accountId)
    .first<{ n: number }>();
  return {
    ...(lastRunAt ? { lastRunAt } : {}),
    ...(runs && runs.n > 0 ? { edition: runs.n } : {}),
    nextRunAt: lastRunAt ? addMs(lastRunAt, everyHours * 3_600_000) : nowInstant(),
    pending: live ? (live.status === "running" ? "running" : "queued") : "none",
  };
};
