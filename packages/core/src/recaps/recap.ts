import type { ArticleBlock } from "../model/digest.js";
import type { Instant } from "../time/instant.js";

/** Which side of a topic a recap looks at: its events, its field, or both. */
export const RECAP_ANGLES = ["news", "learning", "both"] as const;
export type RecapAngle = (typeof RECAP_ANGLES)[number];

/**
 * RC-8: a recap is written (`ready`), being written now (`writing`), waiting
 * for the coworker (`queued`), or waiting a day after a failed try (`failed`).
 */
export const RECAP_STATUSES = ["queued", "writing", "failed", "ready"] as const;
export type RecapStatus = (typeof RECAP_STATUSES)[number];

export interface RecapSource {
  readonly title: string;
  readonly url: string;
  /** When the source was published, when it says. */
  readonly publishedAt?: Instant;
}

/** One month of the year and what happened in it. */
export interface RecapMonth {
  /** 1-12. */
  readonly month: number;
  readonly text: string;
}

/** RC-8: one topic of the recap list; a ready entry carries what its card shows. */
export interface RecapEntry {
  readonly topicId: string;
  readonly topicTitle: string;
  readonly year: number;
  readonly status: RecapStatus;
  /** Present when ready. */
  readonly id?: string;
  readonly title?: string;
  readonly gist?: string;
  readonly writtenAt?: Instant;
}

/** RC-8: the recap year and every topic's entry. */
export interface RecapList {
  readonly year: number;
  readonly recaps: readonly RecapEntry[];
}

/** RC-7: a written recap of one topic's year. */
export interface Recap {
  readonly id: string;
  readonly topicId: string;
  readonly topicTitle: string;
  readonly angle: RecapAngle;
  readonly year: number;
  readonly title: string;
  readonly gist: string;
  readonly article: readonly ArticleBlock[];
  readonly timeline: readonly RecapMonth[];
  readonly sources: readonly RecapSource[];
  readonly writtenAt: Instant;
}

/** RC-1: the year a recap looks back on — the calendar year before the current UTC one. */
export const recapYear = (now: Instant): number => new Date(now).getUTCFullYear() - 1;
