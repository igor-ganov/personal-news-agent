import type { Digest, DigestItem, DigestPeriod, Window } from "../model/digest.js";
import type { DigestId, TopicId } from "../model/ids.js";
import { addDays, toEpochMs, type Instant } from "../time/instant.js";
import { digestItemCount, digestItems, digestsOfTopic, type DigestMap } from "./select.js";

const DAY_MS = 86_400_000;

/** Window lengths up to which a window counts as a day, a week, a month; beyond is a year. */
const BUCKETS: readonly (readonly [number, DigestPeriod])[] = [
  [1.5 * DAY_MS, "day"],
  [10 * DAY_MS, "week"],
  [45 * DAY_MS, "month"],
];

/** The period a window is closest to, so a prompt can scale how hard it searches. */
export const periodOf = (window: Window): DigestPeriod => {
  const length = toEpochMs(window.to) - toEpochMs(window.from);
  return BUCKETS.find(([limit]) => length <= limit)?.[1] ?? "year";
};

/** How far back a first request looks. */
const FIRST_LOOK_BACK_DAYS = -1;

/** "News since" for a topic: where its newest digest ended, or a day back. */
export const topicSince = (digests: DigestMap, topicId: TopicId, now: Instant): Instant =>
  digestsOfTopic(digests, topicId)[0]?.window.to ?? addDays(now, FIRST_LOOK_BACK_DAYS);

/** The digests one feed request gathered, one per topic, over one shared window. */
export interface FeedBatch {
  readonly id: string;
  readonly window: Window;
  readonly digests: readonly Digest[];
}

/** Every feed request, newest window first. */
export const feedBatches = (digests: DigestMap): FeedBatch[] => {
  const groups = Object.values(digests).reduce<Map<string, Digest[]>>((byBatch, digest) => {
    if (digest.batch) byBatch.set(digest.batch, [...(byBatch.get(digest.batch) ?? []), digest]);
    return byBatch;
  }, new Map());
  return [...groups.entries()]
    .map(([id, members]) => ({ id, window: members[0]!.window, digests: members }))
    .sort((a, b) => toEpochMs(b.window.to) - toEpochMs(a.window.to));
};

/** "News since" for the feed: where the last feed request ended, or a day back. */
export const feedSince = (digests: DigestMap, now: Instant): Instant =>
  feedBatches(digests)[0]?.window.to ?? addDays(now, FIRST_LOOK_BACK_DAYS);

/** One card of the compiled feed, with the address of its article. */
export interface FeedEntry {
  readonly item: DigestItem;
  readonly topicId: TopicId;
  readonly topicTitle: string;
  readonly digestId: DigestId;
  /** The item's place in its digest, which the article route names. */
  readonly index: number;
}

/** A story's identity across topics: the page without tracking, fragment or trailing slash. */
const storyKey = (url: string): string => {
  try {
    const parsed = new URL(url);
    return `${parsed.host}${parsed.pathname.replace(/\/+$/, "")}`;
  } catch {
    return url.trim();
  }
};

const publishedMs = (entry: FeedEntry): number =>
  entry.item.publishedAt ? toEpochMs(entry.item.publishedAt) : Number.NEGATIVE_INFINITY;

/**
 * One feed from the digests of many topics: every item once — a story two
 * topics both found keeps the first topic's card — newest news first, undated
 * last. Nothing is asked of a model; it is a merge.
 */
export const compileFeed = (
  digests: readonly Digest[],
  topicTitles: Readonly<Record<string, string>>,
): FeedEntry[] => {
  const entries = digests.flatMap((digest) =>
    digestItems(digest).map((item, index) => ({
      item,
      topicId: digest.topicId,
      topicTitle: topicTitles[digest.topicId] ?? "",
      digestId: digest.id,
      index,
    })),
  );
  const seen = new Set<string>();
  const unique = entries.filter((entry) => {
    const key = storyKey(entry.item.url);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return unique
    .map((entry, order) => ({ entry, order }))
    .sort((a, b) => publishedMs(b.entry) - publishedMs(a.entry) || a.order - b.order)
    .map(({ entry }) => entry);
};

export type LatestNews =
  | { readonly kind: "ready"; readonly items: number; readonly at: Instant }
  | { readonly kind: "missing" };

/** What a topic's newest digest holds, for a line under its name. */
export const latestNews = (digests: DigestMap, topicId: TopicId): LatestNews => {
  const newest = digestsOfTopic(digests, topicId)[0];
  return newest ? { kind: "ready", items: digestItemCount(newest), at: newest.generatedAt } : { kind: "missing" };
};
