import type { FeedJobInput, FeedTrackBrief } from "@pna/agent";
import { addDays, isBefore, toEpochMs, type FeedKind, type FeedProfile, type FeedTopicProfile, type Instant } from "@pna/core";

/** Stories per news topic per run: the same for every topic, so no topic crowds out another. */
export const NEWS_QUOTA = 2;
/** Learning tracks served per run, and items per track. */
export const TRACKS_PER_RUN = 3;
export const LEARNING_QUOTA = 1;
/** How far back "already shown" reaches, and how much of it the brief carries. */
export const SEEN_DAYS = 60;
export const SEEN_LIMIT = 600;
const COVERED_LIMIT = 60;
const RECENT_LIMIT = 5;

/** What the planner needs to know about an item the owner was already shown. */
export interface FeedHistoryItem {
  readonly kind: FeedKind;
  readonly topicId: string;
  readonly urlKey: string;
  readonly concepts: readonly string[];
  readonly title: string;
  readonly addedAt: Instant;
}

export interface FeedHistory {
  /** Where the last finished run's window ended. */
  readonly lastWindowTo?: Instant;
  readonly items: readonly FeedHistoryItem[];
}

const newestFirst = (items: readonly FeedHistoryItem[]): FeedHistoryItem[] =>
  [...items].sort((a, b) => toEpochMs(b.addedAt) - toEpochMs(a.addedAt));

const lastServed = (items: readonly FeedHistoryItem[], topicId: string): number => {
  const last = items.find((item) => item.kind === "learning" && item.topicId === topicId);
  return last ? toEpochMs(last.addedAt) : Number.NEGATIVE_INFINITY;
};

const trackOf = (items: readonly FeedHistoryItem[], topic: FeedTopicProfile): FeedTrackBrief => {
  const own = items.filter((item) => item.kind === "learning" && item.topicId === topic.id);
  return {
    topic,
    quota: LEARNING_QUOTA,
    covered: [...new Set(own.flatMap((item) => item.concepts))].slice(0, COVERED_LIMIT),
    recent: own.slice(0, RECENT_LIMIT).map((item) => ({ title: item.title, concepts: item.concepts })),
  };
};

/**
 * FD-3: turns the owner's profile and what he was already shown into the next
 * run. Pure: the clock and the history come in, the brief goes out.
 */
export const planFeed = (profile: FeedProfile, history: FeedHistory, now: Instant): FeedJobInput => {
  const items = newestFirst(history.items);
  const dayAgo = addDays(now, -1);
  const from = history.lastWindowTo && isBefore(history.lastWindowTo, dayAgo) ? history.lastWindowTo : dayAgo;
  const seenSince = addDays(now, -SEEN_DAYS);
  const order = new Map(profile.learning.map((topic, index) => [topic.id, index]));
  const tracks = [...profile.learning]
    .sort((a, b) => lastServed(items, a.id) - lastServed(items, b.id) || (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
    .slice(0, TRACKS_PER_RUN);
  return {
    window: { from, to: now },
    language: profile.news[0]?.language ?? profile.learning[0]?.language ?? "ru",
    news: profile.news.map((topic) => ({ topic, quota: NEWS_QUOTA })),
    learning: tracks.map((topic) => trackOf(items, topic)),
    seenUrls: [...new Set(items.filter((item) => !isBefore(item.addedAt, seenSince)).map((item) => item.urlKey))]
      .filter((key) => key.length > 0)
      .slice(0, SEEN_LIMIT),
  };
};
