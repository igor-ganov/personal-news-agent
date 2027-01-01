import { termPattern, type FeedTerm } from "@pna/core";

/** A run of an article's text: plain words, or a term the reader can have explained. */
export type TermPart =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "term"; readonly index: number; readonly text: string };

export interface MarkedText {
  readonly parts: readonly TermPart[];
  /** The terms marked so far in the article, this text included. */
  readonly taken: ReadonlySet<number>;
}


interface Hit {
  readonly index: number;
  readonly at: number;
  readonly text: string;
}

const firstHit = (text: string, terms: readonly FeedTerm[], taken: ReadonlySet<number>): Hit | undefined =>
  terms
    .flatMap((term, index) => {
      if (taken.has(index) || term.term.trim() === "") return [];
      const match = termPattern(term.term).exec(text);
      return match ? [{ index, at: match.index, text: match[0] }] : [];
    })
    .sort((a, b) => a.at - b.at)[0];

const plain = (text: string): readonly TermPart[] => (text ? [{ kind: "text", text }] : []);

/**
 * NT-5: splits `text` so the first occurrence of each term not yet `taken`
 * earlier in the article becomes a term part; everything else stays text.
 */
export const markTerms = (text: string, terms: readonly FeedTerm[], taken: ReadonlySet<number>): MarkedText => {
  const hit = firstHit(text, terms, taken);
  if (!hit) return { parts: plain(text), taken };
  const rest = markTerms(text.slice(hit.at + hit.text.length), terms, new Set([...taken, hit.index]));
  return {
    parts: [...plain(text.slice(0, hit.at)), { kind: "term", index: hit.index, text: hit.text }, ...rest.parts],
    taken: rest.taken,
  };
};
