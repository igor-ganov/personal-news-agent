import { readingMinutes, type DigestItem, type FeedSource, type Recap } from "@pna/core";
import type { TimelineEntry } from "../digests/pna-article-view.js";
import { formatFeedDate } from "../digests/feed-item.js";

/* The wording is the app's UI copy, Russian by design. */

const RU_MONTH = new Intl.DateTimeFormat("ru-RU", { month: "long", timeZone: "UTC" });

/** "Март" for 3: the month alone, in the nominative, capitalised. */
export const monthLabel = (month: number): string => {
  const name = RU_MONTH.format(new Date(Date.UTC(2000, month - 1, 15)));
  return `${name.charAt(0).toUpperCase()}${name.slice(1)}`;
};

/** What the article reader needs to show a recap. */
export interface RecapReading {
  readonly item: DigestItem;
  readonly kind: string;
  readonly byline: string;
  readonly timeline: readonly TimelineEntry[];
  readonly sources: readonly FeedSource[];
}

/** RA-3: a recap as the reader's article — no single original, but dated sources and the months of the year. */
export const recapReading = (recap: Recap, now: Date = new Date()): RecapReading => {
  const item: DigestItem = {
    title: recap.title,
    url: "",
    sourceTitle: recap.topicTitle,
    publishedAt: null,
    summary: recap.gist,
    relevance: "",
    tags: [],
    article: recap.article,
  };
  const minutes = readingMinutes(item);
  return {
    item,
    kind: `Итоги года · ${recap.topicTitle}`,
    // The bar says the year and the title says the rest; the byline only adds how long it reads.
    byline: minutes > 0 ? `${minutes} мин чтения` : String(recap.year),
    timeline: [...recap.timeline].sort((a, b) => a.month - b.month).map((entry) => ({ label: monthLabel(entry.month), text: entry.text })),
    sources: recap.sources.map((source) => ({
      title: [source.title || source.url, formatFeedDate(source.publishedAt ?? "", now)].filter(Boolean).join(" · "),
      url: source.url,
    })),
  };
};
