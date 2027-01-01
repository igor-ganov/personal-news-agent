import type { ArticleBlock } from "../model/digest.js";
import type { Instant } from "../time/instant.js";

export const FEED_KINDS = ["news", "learning"] as const;
export type FeedKind = (typeof FEED_KINDS)[number];

/** A learning item is either a real article or the coworker's own compilation of several. */
export const LEARNING_FORMATS = ["article", "compilation"] as const;
export type LearningFormat = (typeof LEARNING_FORMATS)[number];

export interface FeedSource {
  readonly title: string;
  readonly url: string;
}

/** FD-5: one entry of the feed as the server stores and serves it. */
export interface FeedItem {
  readonly id: string;
  readonly kind: FeedKind;
  readonly topicId: string;
  readonly topicTitle: string;
  readonly title: string;
  /** The original; "" for a compilation, which has only sources. */
  readonly url: string;
  readonly sourceTitle: string;
  /** When the original was published; undefined for a compilation. */
  readonly publishedAt?: Instant;
  readonly gist: string;
  readonly article: readonly ArticleBlock[];
  /** News items have no format. */
  readonly format?: LearningFormat;
  readonly concepts: readonly string[];
  readonly buildsOn: readonly string[];
  readonly sources: readonly FeedSource[];
  readonly imageUrl?: string;
  /** When the feed run that brought it finished. */
  readonly addedAt: Instant;
  /** NT-1: one line on why it matters to this reader; absent when there is no concrete reason. */
  readonly note?: string;
  /** NT-1: hard words of the text, each with a plain explanation; absent or empty when none. */
  readonly terms?: readonly FeedTerm[];
  /** ED-2: the coworker picked it as the lead story of its run. */
  readonly lead?: true;
}

/** A hard word that occurs in an item's text, and what it means. */
export interface FeedTerm {
  readonly term: string;
  readonly explanation: string;
}

/** FD-8: what the feed screen says about the schedule. */
export interface FeedStatus {
  /** The last finished run, if any. */
  readonly lastRunAt?: Instant;
  /** When the server will order the next run by itself. */
  readonly nextRunAt: Instant;
  /** A run is ordered or running and waits for the coworker. */
  readonly pending: "none" | "queued" | "running";
  /** ED-1: how many runs of this account have finished, the edition's number; absent from an older server. */
  readonly edition?: number;
}
