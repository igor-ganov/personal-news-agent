import type { JobStore } from "../jobs/db.js";
import type { CoworkerTool } from "../coworker/tools.js";
import { feedReport, type ReportItem, type ReportRun } from "./report.js";

const MAX_RUNS = 20;

const strings = (raw: string): string[] => {
  const parsed: unknown = JSON.parse(raw);
  return Array.isArray(parsed) ? parsed.filter((one): one is string => typeof one === "string") : [];
};

const gapsOf = (raw: string): ReportRun["gaps"] => {
  const parsed: unknown = JSON.parse(raw);
  return Array.isArray(parsed)
    ? parsed.flatMap((gap: unknown) =>
        typeof gap === "object" && gap !== null && "topic_id" in gap && "reason" in gap
          ? [{ topic_id: String(gap.topic_id), reason: String(gap.reason) }]
          : [],
      )
    : [];
};

/** QL-1: the quality numbers of the last finished runs of every account, for the live check. */
export const feedReportTool = (store: JobStore): CoworkerTool => ({
  name: "feed_report",
  description:
    "Reports the quality of the last finished feed runs: stories per topic, the largest topic's share, gaps, " +
    "median age of news, repeats, the new concepts each learning track got, and how many notes and terms each run wrote. For checking the feed, not for building it.",
  inputSchema: {
    type: "object",
    properties: { runs: { type: "number", description: `How many recent runs, at most ${MAX_RUNS}.` } },
    additionalProperties: false,
  },
  run: async (_deps, args) => {
    const limit = Math.min(MAX_RUNS, Math.max(1, Number(args["runs"]) || 5));
    const { results: runRows } = await store.DB.prepare(
      `SELECT id, finished_at, gaps FROM feed_runs WHERE status = 'done' ORDER BY finished_at DESC LIMIT ?`,
    )
      .bind(limit)
      .all<{ id: string; finished_at: string; gaps: string }>();
    const runs: ReportRun[] = (runRows ?? [])
      .map((row) => ({ id: row.id, finishedAt: row.finished_at, gaps: gapsOf(row.gaps) }))
      .reverse();
    const { results: itemRows } = await store.DB.prepare(
      `SELECT run_id, kind, topic_id, url_key, published_at, concepts, builds_on, note, json_array_length(terms) AS term_count FROM feed_items
       WHERE run_id IN (SELECT value FROM json_each(?))`,
    )
      .bind(JSON.stringify(runs.map((run) => run.id)))
      .all<{ run_id: string; kind: string; topic_id: string; url_key: string; published_at: string | null; concepts: string; builds_on: string; note: string; term_count: number }>();
    const items: ReportItem[] = (itemRows ?? []).map((row) => ({
      runId: row.run_id,
      kind: row.kind === "learning" ? "learning" : "news",
      topicId: row.topic_id,
      urlKey: row.url_key,
      ...(row.published_at ? { publishedAt: row.published_at } : {}),
      concepts: strings(row.concepts),
      buildsOn: strings(row.builds_on),
      note: row.note.length > 0,
      terms: row.term_count,
    }));
    return { text: JSON.stringify({ runs: feedReport(runs, items) }) };
  },
});
