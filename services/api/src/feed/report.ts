/** One stored item, as much as the quality report needs. */
export interface ReportItem {
  readonly runId: string;
  readonly kind: "news" | "learning";
  readonly topicId: string;
  readonly urlKey: string;
  readonly publishedAt?: string;
  readonly concepts: readonly string[];
  readonly buildsOn: readonly string[];
  /** NT-6: the item carries a note. */
  readonly note?: boolean;
  /** NT-6: how many terms it explains. */
  readonly terms?: number;
}

export interface ReportRun {
  readonly id: string;
  readonly finishedAt: string;
  readonly gaps: readonly { readonly topic_id: string; readonly reason: string }[];
}

export interface RunReport {
  readonly runId: string;
  readonly finishedAt: string;
  readonly newsPerTopic: Readonly<Record<string, number>>;
  /** Share of the run's news held by its largest topic. */
  readonly largestTopicShare: number;
  readonly gaps: readonly { readonly topic_id: string; readonly reason: string }[];
  /** Median age of the news at the moment the run finished, in hours. */
  readonly medianNewsAgeHours: number | undefined;
  /** Pages of this run already brought by an earlier run. */
  readonly repeats: number;
  /** Per learning track: concepts first taught in this run, and what it built on. */
  readonly learning: Readonly<Record<string, { readonly newConcepts: readonly string[]; readonly buildsOn: readonly string[] }>>;
  /** NT-6: items with a note, and terms explained, in this run. */
  readonly notes: number;
  readonly terms: number;
}

const median = (values: readonly number[]): number | undefined => {
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 0) return undefined;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
};

const round = (value: number): number => Math.round(value * 10) / 10;

/**
 * QL-1: how balanced, fresh, new and progressive each run was. Runs come
 * oldest first; each is judged against everything before it.
 */
export const feedReport = (runs: readonly ReportRun[], items: readonly ReportItem[]): RunReport[] =>
  runs.map((run, index) => {
    const earlier = new Set(runs.slice(0, index).map((r) => r.id));
    const before = items.filter((item) => earlier.has(item.runId));
    const own = items.filter((item) => item.runId === run.id);
    const news = own.filter((item) => item.kind === "news");
    const perTopic = news.reduce<Record<string, number>>((counts, item) => ({ ...counts, [item.topicId]: (counts[item.topicId] ?? 0) + 1 }), {});
    const seenKeys = new Set(before.map((item) => item.urlKey).filter((key) => key.length > 0));
    const finished = Date.parse(run.finishedAt);
    const ages = news.flatMap((item) => (item.publishedAt ? [(finished - Date.parse(item.publishedAt)) / 3_600_000] : []));
    const learning = own.filter((item) => item.kind === "learning");
    const taught = (topicId: string): Set<string> =>
      new Set(before.filter((item) => item.kind === "learning" && item.topicId === topicId).flatMap((item) => item.concepts.map((c) => c.toLowerCase())));
    const medianAge = median(ages);
    return {
      runId: run.id,
      finishedAt: run.finishedAt,
      newsPerTopic: perTopic,
      largestTopicShare: news.length === 0 ? 0 : round(Math.max(...Object.values(perTopic)) / news.length),
      gaps: run.gaps,
      medianNewsAgeHours: medianAge === undefined ? undefined : round(medianAge),
      repeats: own.filter((item) => seenKeys.has(item.urlKey)).length,
      learning: Object.fromEntries(
        learning.map((item) => [
          item.topicId,
          { newConcepts: item.concepts.filter((c) => !taught(item.topicId).has(c.toLowerCase())), buildsOn: item.buildsOn },
        ]),
      ),
      notes: own.filter((item) => item.note === true).length,
      terms: own.reduce((sum, item) => sum + (item.terms ?? 0), 0),
    };
  });
