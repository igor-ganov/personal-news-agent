import type { FeedRole, Topic, TopicLevel } from "../model/topic.js";
import { allTopics, descendantIdsOf, rootTopics, type TopicMap } from "../topics/tree.js";

export const feedRoleOf = (topic: Topic): FeedRole => topic.feed ?? "both";

/** One root topic as the feed planner sees it: everything of its branch in a few lines. */
export interface FeedTopicProfile {
  readonly id: string;
  readonly title: string;
  readonly brief: string;
  /** Focus areas of the root, then each sub-topic and its focus areas. */
  readonly focus: readonly string[];
  readonly excludes: readonly string[];
  readonly language: string;
  readonly level: TopicLevel;
}

/**
 * FD-1: what the server needs to plan the feed. The topic tree stays in the
 * state document, which the server never reads; this derived snapshot is sent
 * instead whenever it changes.
 */
export interface FeedProfile {
  readonly version: 1;
  readonly news: readonly FeedTopicProfile[];
  readonly learning: readonly FeedTopicProfile[];
}

/**
 * FD-1: the bounds the server checks a profile against. The app fits its
 * profile into them, so a large topic tree is cut, never refused.
 */
export const FEED_PROFILE_LIMITS = {
  topics: 40,
  title: 200,
  brief: 2000,
  focusItems: 80,
  focusItem: 500,
  excludes: 50,
  exclude: 300,
  language: 20,
} as const;

const cut = (max: number) => (text: string): string => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

const focusOf = (topic: Topic, prefix: string): string[] =>
  topic.focusAreas.map((area) => {
    const label = area.detail.trim() ? `${area.title} — ${area.detail.trim()}` : area.title;
    return prefix ? `${prefix}: ${label}` : label;
  });

const unique = (values: readonly string[]): string[] =>
  [...new Set(values.map((value) => value.trim()).filter((value) => value.length > 0))];

const profileOf = (topics: TopicMap, root: Topic): FeedTopicProfile => {
  const branch = new Set(descendantIdsOf(topics, root.id));
  const descendants = allTopics(topics).filter((topic) => branch.has(topic.id));
  return {
    id: root.id,
    title: cut(FEED_PROFILE_LIMITS.title)(root.title),
    brief: cut(FEED_PROFILE_LIMITS.brief)(root.brief),
    focus: unique([
      ...focusOf(root, ""),
      ...descendants.flatMap((topic) => [topic.title, ...focusOf(topic, topic.title)]),
    ])
      .slice(0, FEED_PROFILE_LIMITS.focusItems)
      .map(cut(FEED_PROFILE_LIMITS.focusItem)),
    excludes: unique([root, ...descendants].flatMap((topic) => topic.excludes))
      .slice(0, FEED_PROFILE_LIMITS.excludes)
      .map(cut(FEED_PROFILE_LIMITS.exclude)),
    language: cut(FEED_PROFILE_LIMITS.language)(root.language),
    level: root.level,
  };
};

const IN_NEWS: ReadonlySet<FeedRole> = new Set(["both", "news"]);
const IN_LEARNING: ReadonlySet<FeedRole> = new Set(["both", "learning"]);

export const feedProfile = (topics: TopicMap): FeedProfile => {
  const roots = rootTopics(topics);
  const withRole = (roles: ReadonlySet<FeedRole>): FeedTopicProfile[] =>
    roots
      .filter((root) => roles.has(feedRoleOf(root)))
      .slice(0, FEED_PROFILE_LIMITS.topics)
      .map((root) => profileOf(topics, root));
  return { version: 1, news: withRole(IN_NEWS), learning: withRole(IN_LEARNING) };
};

/** A story's identity across topics and runs: the page without scheme, www, query, fragment or trailing slash. */
export const storyKey = (url: string): string => {
  try {
    const parsed = new URL(url.trim());
    return `${parsed.host.replace(/^www\./, "")}${parsed.pathname.replace(/\/+$/, "")}`.toLowerCase();
  } catch {
    return url.trim();
  }
};
