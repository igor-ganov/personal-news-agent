import type { Digest, DigestId, DigestItem, TopicId } from "@pna/core";
import { afterEach, describe, expect, it } from "vitest";
import { mount, query, queryAll, text, unmountAll } from "../testing/dom.js";
import { PnaDigestView } from "./pna-digest-view.js";

afterEach(unmountAll);

const words = (n: number): string => Array.from({ length: n }, () => "word").join(" ");

const item = (title: string, over: Partial<DigestItem> = {}): DigestItem => ({
  title,
  url: `https://example.org/${title}`,
  sourceTitle: "Example",
  publishedAt: null,
  summary: `Gist of ${title}`,
  relevance: `Why ${title} matters`,
  tags: [],
  article: [{ kind: "paragraph", text: words(400) }],
  ...over,
});

const digest: Digest = {
  id: "d1" as DigestId,
  topicId: "t1" as TopicId,
  period: "day",
  window: { from: "2026-08-21T00:00:00.000Z" as never, to: "2026-08-22T00:00:00.000Z" as never },
  generatedAt: "2026-08-22T09:00:00.000Z" as never,
  headline: "Headline",
  summary: "What changed",
  sections: [
    { title: "Releases", items: [item("one", { imageUrl: "https://cdn.example.org/1.jpg" }), item("two")] },
    { title: "Research", items: [item("three")] },
  ],
  sourceIds: [],
};

const view = async (): Promise<PnaDigestView> => {
  const element = new PnaDigestView();
  element.digest = digest;
  return mount(element);
};

describe("pna-digest-view — a feed of cards", () => {
  it("shows every item as a card that opens its article", async () => {
    const element = await view();
    const links = queryAll<HTMLAnchorElement>(element, "a.card");
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["#/a/d1/0", "#/a/d1/1", "#/a/d1/2"]);
  });

  it("gives each card a poster, the gist and how long the article takes to read", async () => {
    const element = await view();
    const first = queryAll<HTMLElement>(element, "a.card")[0]!;
    expect(first.querySelector("ui-poster")?.getAttribute("src")).toBe("https://cdn.example.org/1.jpg");
    expect(first.textContent).toContain("Gist of one");
    expect(first.textContent).toContain("2 мин");
  });

  it("leads with a big card and keeps the rest compact, so the feed is not one long column of equal boxes", async () => {
    const element = await view();
    expect(queryAll(element, "a.card.lead")).toHaveLength(1);
    expect(queryAll<HTMLElement>(element, "a.card")[0]?.classList.contains("lead")).toBe(true);
  });

  it("keeps the feed short: why it matters is read in the article, not on the card", async () => {
    const element = await view();
    expect(text(element)).not.toContain("Why one matters");
  });

  it("still opens an item collected before articles, without promising a reading time", async () => {
    const element = new PnaDigestView();
    element.digest = { ...digest, sections: [{ title: "Old", items: [item("old", { article: undefined })] }] };
    await mount(element);
    expect(query(element, "a.card")?.getAttribute("href")).toBe("#/a/d1/0");
    expect(query(element, "a.card")?.textContent).not.toContain("мин");
  });
});
