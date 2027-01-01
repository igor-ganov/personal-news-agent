import type { ArticleBlock, Digest, DigestItem } from "../model/digest.js";
import type { DigestId } from "../model/ids.js";
import { digestItems, type DigestMap } from "./select.js";

/** Comfortable reading pace on a phone, in words a minute. */
const WORDS_PER_MINUTE = 200;

/** The plain text of a block, as read aloud or searched. */
export const blockText = (block: ArticleBlock): string => {
  switch (block.kind) {
    case "points":
      return block.items.join(" ");
    case "quote":
      return `${block.text} ${block.by}`;
    case "figure":
      return `${block.value} ${block.text}`;
    case "paragraph":
    case "heading":
      return block.text;
  }
};

const wordCount = (text: string): number => text.split(/\s+/).filter((word) => word.length > 0).length;

/** Minutes a run of blocks takes to read; zero when there are none. */
export const articleMinutes = (blocks: readonly ArticleBlock[]): number => {
  const words = blocks.reduce((sum, block) => sum + wordCount(blockText(block)), 0);
  return words === 0 ? 0 : Math.max(1, Math.round(words / WORDS_PER_MINUTE));
};

/** Minutes the article takes to read; zero when the item has no article. */
export const readingMinutes = (item: DigestItem): number => articleMinutes(item.article ?? []);

export interface OpenArticle {
  readonly digest: Digest;
  readonly item: DigestItem;
}

/** The item at `index` counted through the whole digest, sections included. */
export const articleAt = (digests: DigestMap, id: DigestId, index: number): OpenArticle | undefined => {
  const digest = digests[id];
  const item = digest ? digestItems(digest)[index] : undefined;
  return digest && item ? { digest, item } : undefined;
};
