import type { Instant } from "../time/instant.js";
import type { DigestId, SourceId, TopicId } from "./ids.js";

export const DIGEST_PERIODS = ["day", "week", "month", "year"] as const;
export type DigestPeriod = (typeof DIGEST_PERIODS)[number];

/** Half-open interval `[from, to)`. */
export interface Window {
  readonly from: Instant;
  readonly to: Instant;
}

/**
 * One block of an article written for reading on a phone: short paragraphs
 * broken up by subheadings, lists, quotes and the numbers worth remembering.
 */
export type ArticleBlock =
  | { readonly kind: "paragraph"; readonly text: string }
  | { readonly kind: "heading"; readonly text: string }
  | { readonly kind: "points"; readonly items: readonly string[] }
  | { readonly kind: "quote"; readonly text: string; readonly by: string }
  | { readonly kind: "figure"; readonly value: string; readonly text: string };

export type ArticleBlockKind = ArticleBlock["kind"];

export const ARTICLE_BLOCK_KINDS = ["paragraph", "heading", "points", "quote", "figure"] as const satisfies readonly ArticleBlockKind[];

export interface DigestItem {
  readonly title: string;
  readonly url: string;
  readonly sourceTitle: string;
  readonly publishedAt: Instant | null;
  /** One or two sentences: the gist, shown in the feed. */
  readonly summary: string;
  /** Why this matters *for this topic's focus areas*. */
  readonly relevance: string;
  readonly tags: readonly string[];
  /** The poster picture of the source page; absent for items collected before posters. */
  readonly imageUrl?: string;
  /** The full story retold from the source; absent for items collected before articles. */
  readonly article?: readonly ArticleBlock[];
}

export interface DigestSection {
  readonly title: string;
  readonly items: readonly DigestItem[];
}

export interface Digest {
  readonly id: DigestId;
  readonly topicId: TopicId;
  readonly period: DigestPeriod;
  readonly window: Window;
  readonly generatedAt: Instant;
  readonly headline: string;
  /** The "выжимка" itself — what actually changed in the window. */
  readonly summary: string;
  readonly sections: readonly DigestSection[];
  readonly sourceIds: readonly SourceId[];
  /** The feed request that gathered this digest along with every other topic's; absent for a topic's own. */
  readonly batch?: string;
}

/** A digest as returned by a content provider, before it gets an id. */
export type DigestDraft = Omit<Digest, "id" | "topicId" | "period" | "window" | "generatedAt">;
