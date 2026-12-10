import type { DigestItem } from "@pna/core";
import { afterEach, describe, expect, it } from "vitest";
import { mount, query, queryAll, text, unmountAll } from "../testing/dom.js";
import { PnaArticleView } from "./pna-article-view.js";

afterEach(unmountAll);

const item: DigestItem = {
  title: "Runtime 2.0 ships",
  url: "https://example.org/runtime-2",
  sourceTitle: "Example blog",
  publishedAt: null,
  summary: "The gist in one line",
  relevance: "It halves your cold starts",
  tags: ["runtime"],
  imageUrl: "https://cdn.example.org/poster.jpg",
  article: [
    { kind: "paragraph", text: "What happened, first." },
    { kind: "figure", value: "2×", text: "faster cold start" },
    { kind: "heading", text: "What changed" },
    { kind: "points", items: ["One", "Two", "Three"] },
    { kind: "quote", text: "We rewrote the loader.", by: "The team" },
    { kind: "paragraph", text: "What it means." },
  ],
};

const view = async (over: Partial<DigestItem> = {}): Promise<PnaArticleView> => {
  const element = new PnaArticleView();
  element.item = { ...item, ...over };
  return mount(element);
};

describe("pna-article-view — an article worth reading", () => {
  it("opens with the poster, the title and the gist", async () => {
    const element = await view();
    expect(query(element, "ui-poster")?.getAttribute("src")).toBe("https://cdn.example.org/poster.jpg");
    expect(query(element, "h1")?.textContent).toBe("Runtime 2.0 ships");
    expect(query(element, ".standfirst")?.textContent).toContain("The gist in one line");
  });

  it("says where it comes from and how long it takes to read", async () => {
    const element = await view();
    expect(query(element, ".byline")?.textContent).toContain("Example blog");
    expect(query(element, ".byline")?.textContent).toContain("1 мин");
  });

  it("breaks the story up: subheadings, a list, a quote with its author and the number that matters", async () => {
    const element = await view();
    expect(queryAll(element, ".body h2").map((h) => h.textContent)).toEqual(["What changed"]);
    expect(queryAll(element, ".body li").map((li) => li.textContent?.trim())).toEqual(["One", "Two", "Three"]);
    expect(query(element, ".body blockquote")?.textContent).toContain("We rewrote the loader.");
    expect(query(element, ".body blockquote cite")?.textContent).toContain("The team");
    expect(query(element, ".body .figure .value")?.textContent).toBe("2×");
    expect(query(element, ".body .figure")?.textContent).toContain("faster cold start");
  });

  it("the first paragraph leads, larger than the rest", async () => {
    const element = await view();
    expect(queryAll(element, ".body p.lead")).toHaveLength(1);
    expect(query(element, ".body p.lead")?.textContent).toBe("What happened, first.");
  });

  it("says why it matters for the reader, set apart from the story", async () => {
    const element = await view();
    expect(query(element, "aside.why")?.textContent).toContain("It halves your cold starts");
  });

  it("ends with a way to the original page", async () => {
    const element = await view();
    const link = query<HTMLAnchorElement>(element, "a.source");
    expect(link?.getAttribute("href")).toBe("https://example.org/runtime-2");
    expect(link?.getAttribute("target")).toBe("_blank");
    expect(link?.getAttribute("rel")).toContain("noopener");
  });

  it("an item collected before articles shows its gist and points to the source", async () => {
    const element = await view({ article: undefined });
    expect(query(element, ".body")).toBeNull();
    expect(text(element)).toContain("The gist in one line");
    expect(text(element)).toContain("Полный текст");
    expect(query(element, "a.source")).not.toBeNull();
  });
});
