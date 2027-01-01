import { recapYear, type FeedProfile, type Instant, type Recap } from "@pna/core";
import { recapTopics } from "./plan.js";

export interface RecapReportLine {
  readonly topicId: string;
  readonly topicTitle: string;
  readonly year: number;
  readonly title: string;
  readonly blocks: number;
  readonly words: number;
  readonly sources: number;
  /** Sources dated inside the year itself (reviews published after it are not counted here). */
  readonly sourcesInYear: number;
  readonly timelineMonths: readonly number[];
  readonly writtenAt: Instant;
}

export interface RecapReport {
  readonly year: number;
  readonly recaps: readonly RecapReportLine[];
  /** Per account, the profile topics still without a recap of the year. */
  readonly missing: readonly { readonly accountId: string; readonly topics: readonly string[] }[];
}

const wordsOf = (recap: Recap): number =>
  recap.article
    .flatMap((block) => ("items" in block ? block.items : [block.text]))
    .join(" ")
    .split(/\s+/)
    .filter((word) => word.length > 0).length;

const lineOf = (recap: Recap): RecapReportLine => ({
  topicId: recap.topicId,
  topicTitle: recap.topicTitle,
  year: recap.year,
  title: recap.title,
  blocks: recap.article.length,
  words: wordsOf(recap),
  sources: recap.sources.length,
  sourcesInYear: recap.sources.filter((source) => source.publishedAt && new Date(source.publishedAt).getUTCFullYear() === recap.year).length,
  timelineMonths: recap.timeline.map((entry) => entry.month),
  writtenAt: recap.writtenAt,
});

/** RC-9: how long, how well sourced and how complete the recaps of the year are. */
export const recapReport = (
  now: Instant,
  recaps: readonly (Recap & { readonly accountId: string })[],
  profiles: readonly { readonly accountId: string; readonly profile: FeedProfile }[],
): RecapReport => {
  const year = recapYear(now);
  const done = new Set(recaps.filter((recap) => recap.year === year).map((recap) => `${recap.accountId}/${recap.topicId}`));
  return {
    year,
    recaps: recaps.filter((recap) => recap.year === year).map(lineOf),
    missing: profiles.flatMap(({ accountId, profile }) => {
      const topics = recapTopics(profile)
        .map(({ topic }) => topic.id)
        .filter((id) => !done.has(`${accountId}/${id}`));
      return topics.length > 0 ? [{ accountId, topics }] : [];
    }),
  };
};
