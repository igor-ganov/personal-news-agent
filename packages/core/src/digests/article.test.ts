import { describe, expect, it } from "vitest";
import type { DigestItem } from "../model/digest.js";
import type { DigestId } from "../model/ids.js";
import { makeDigest } from "../testing/builders.js";
import { articleAt, readingMinutes } from "./article.js";

const item = (over: Partial<DigestItem> = {}): DigestItem => ({
  title: "Title",
  url: "https://example.org/a",
  sourceTitle: "Example",
  publishedAt: null,
  summary: "Short",
  relevance: "",
  tags: [],
  ...over,
});

const words = (n: number): string => Array.from({ length: n }, () => "word").join(" ");

describe("readingMinutes", () => {
  it("counts every block of the article at about two hundred words a minute", () => {
    const minutes = readingMinutes(
      item({
        article: [
          { kind: "paragraph", text: words(300) },
          { kind: "points", items: [words(50), words(50)] },
          { kind: "quote", text: words(100), by: "Someone" },
        ],
      }),
    );
    expect(minutes).toBe(3);
  });

  it("never says zero for a short article", () => {
    expect(readingMinutes(item({ article: [{ kind: "paragraph", text: "Two words" }] }))).toBe(1);
  });

  it("has nothing to read when the item came without an article", () => {
    expect(readingMinutes(item())).toBe(0);
  });
});

describe("articleAt", () => {
  const digest = makeDigest({
    id: "d1" as DigestId,
    sections: [
      { title: "A", items: [item({ title: "First" }), item({ title: "Second" })] },
      { title: "B", items: [item({ title: "Third" })] },
    ],
  });
  const digests = { [digest.id]: digest };

  it("finds an item by its place in the whole digest, across sections", () => {
    expect(articleAt(digests, digest.id, 2)?.item.title).toBe("Third");
    expect(articleAt(digests, digest.id, 2)?.digest.id).toBe("d1");
  });

  it("finds nothing past the end or in a digest that is gone", () => {
    expect(articleAt(digests, digest.id, 3)).toBeUndefined();
    expect(articleAt(digests, "nope" as DigestId, 0)).toBeUndefined();
  });
});
