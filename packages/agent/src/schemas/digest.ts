import { ARTICLE_BLOCK_KINDS, type ArticleBlock, type DigestDraft, type DigestItem, type DigestSection } from "@pna/core";
import { z } from "zod";
import { parseModelInstant } from "./instant.js";

/**
 * One article block, flat: strict tool schemas take a closed object far more
 * reliably than a union, so every kind carries every field and leaves the ones
 * it does not use empty.
 */
export const articleBlockSchema = z.strictObject({
  kind: z.enum(ARTICLE_BLOCK_KINDS),
  /** Paragraph, heading and quote text; the caption of a figure. */
  text: z.string(),
  /** The entries of a points list. */
  items: z.array(z.string()),
  /** Who said a quote. */
  by: z.string(),
  /** The number a figure shows. */
  value: z.string(),
});

type RawBlock = z.infer<typeof articleBlockSchema>;

/** Each kind keeps only its own fields; a block with nothing to show is undefined. */
const BLOCK: { readonly [K in RawBlock["kind"]]: (raw: RawBlock) => ArticleBlock | undefined } = {
  paragraph: (raw) => (raw.text.trim() ? { kind: "paragraph", text: raw.text.trim() } : undefined),
  heading: (raw) => (raw.text.trim() ? { kind: "heading", text: raw.text.trim() } : undefined),
  points: (raw) => {
    const items = raw.items.map((entry) => entry.trim()).filter((entry) => entry.length > 0);
    return items.length > 0 ? { kind: "points", items } : undefined;
  },
  quote: (raw) => (raw.text.trim() ? { kind: "quote", text: raw.text.trim(), by: raw.by.trim() } : undefined),
  figure: (raw) =>
    raw.value.trim() ? { kind: "figure", value: raw.value.trim(), text: raw.text.trim() } : undefined,
};

/** Keeps each block's own fields and drops blocks with nothing to show. */
export const toArticleBlocks = (raw: readonly RawBlock[]): ArticleBlock[] =>
  raw.map((block) => BLOCK[block.kind](block)).filter((block): block is ArticleBlock => block !== undefined);

export const digestItemSchema = z.strictObject({
  title: z.string(),
  url: z.string(),
  source_title: z.string(),
  /** ISO date, or "" when the source does not say. */
  published_at: z.string(),
  summary: z.string(),
  relevance: z.string(),
  tags: z.array(z.string()),
  article: z.array(articleBlockSchema),
});

export const digestSectionSchema = z.strictObject({
  title: z.string(),
  items: z.array(digestItemSchema),
});

export const digestSchema = z.strictObject({
  headline: z.string(),
  summary: z.string(),
  sections: z.array(digestSectionSchema),
});

export type DigestPayload = z.infer<typeof digestSchema>;

const toItem = (raw: z.infer<typeof digestItemSchema>): DigestItem => ({
  title: raw.title.trim(),
  url: raw.url.trim(),
  sourceTitle: raw.source_title.trim(),
  publishedAt: parseModelInstant(raw.published_at),
  summary: raw.summary.trim(),
  relevance: raw.relevance.trim(),
  tags: raw.tags.map((t) => t.trim()).filter((t) => t.length > 0),
  article: toArticleBlocks(raw.article),
});

/** Empty sections are dropped — an empty heading is noise in a digest. */
export const toDigestDraft = (payload: DigestPayload): DigestDraft => {
  const sections: DigestSection[] = payload.sections
    .map((section) => ({
      title: section.title.trim(),
      items: section.items.map(toItem).filter((item) => item.title.length > 0),
    }))
    .filter((section) => section.items.length > 0);

  return {
    headline: payload.headline.trim(),
    summary: payload.summary.trim(),
    sections,
    sourceIds: [],
  };
};
