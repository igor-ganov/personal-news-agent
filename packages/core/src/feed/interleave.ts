import type { FeedItem } from "./item.js";

/** How many news items come before each learning item when a run has both. */
const NEWS_PER_LEARNING = 2;

const weave = (news: readonly FeedItem[], learning: readonly FeedItem[]): readonly FeedItem[] => {
  const [next, ...rest] = learning;
  return next === undefined || news.length === 0
    ? [...news, ...learning]
    : [...news.slice(0, NEWS_PER_LEARNING), next, ...weave(news.slice(NEWS_PER_LEARNING), rest)];
};

/** The runs in the order they come (newest first, as served), each with its items in order. */
const runsOf = (items: readonly FeedItem[]): readonly (readonly FeedItem[])[] => [
  ...items
    .reduce(
      (runs, item) => runs.set(item.addedAt, [...(runs.get(item.addedAt) ?? []), item]),
      new Map<string, readonly FeedItem[]>(),
    )
    .values(),
];

/**
 * FD-6: news and learning mixed, so the feed never reads as a wall of one
 * kind. Each run keeps its place (newest first); inside it, one learning item
 * follows every two news items, and what is left of either kind closes it.
 */
export const interleaveFeed = (items: readonly FeedItem[]): readonly FeedItem[] =>
  runsOf(items).flatMap((run) =>
    weave(
      run.filter((item) => item.kind === "news"),
      run.filter((item) => item.kind === "learning"),
    ),
  );
