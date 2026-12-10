import { ok, type DigestDraft } from "@pna/core";
import { describe, expect, it, vi } from "vitest";
import { createMockProvider } from "../mock/provider.js";
import { T0, testContext } from "../testing/fixtures.js";
import { findPoster, posterOf, withPosters } from "./poster.js";

const page = (head: string): string => `<!doctype html><html><head>${head}</head><body>text</body></html>`;

describe("posterOf", () => {
  it("takes the Open Graph picture of the page", () => {
    expect(
      posterOf(page(`<meta property="og:image" content="https://cdn.example.org/a.jpg">`), "https://example.org/post"),
    ).toBe("https://cdn.example.org/a.jpg");
  });

  it("reads the attributes in either order and with single quotes", () => {
    expect(
      posterOf(page(`<meta content='https://cdn.example.org/b.png' name='twitter:image'/>`), "https://example.org/"),
    ).toBe("https://cdn.example.org/b.png");
  });

  it("prefers Open Graph over the Twitter card", () => {
    const head = `<meta name="twitter:image" content="https://x.example/t.jpg"><meta property="og:image" content="https://x.example/o.jpg">`;
    expect(posterOf(page(head), "https://x.example/")).toBe("https://x.example/o.jpg");
  });

  it("resolves a relative picture against the page and decodes entities", () => {
    expect(
      posterOf(page(`<meta property="og:image" content="/img/a.jpg?w=1&amp;h=2">`), "https://example.org/news/x"),
    ).toBe("https://example.org/img/a.jpg?w=1&h=2");
  });

  it("keeps only https pictures, so the app never loads a mixed or local address", () => {
    expect(posterOf(page(`<meta property="og:image" content="http://example.org/a.jpg">`), "http://example.org/")).toBe("");
    expect(posterOf(page(`<meta property="og:image" content="data:image/png;base64,AAAA">`), "https://e.org/")).toBe("");
  });

  it("finds nothing on a page without a picture", () => {
    expect(posterOf(page("<title>t</title>"), "https://example.org/")).toBe("");
  });
});

const response = (body: string, type = "text/html; charset=utf-8"): Response =>
  new Response(body, { status: 200, headers: { "content-type": type } });

describe("findPoster", () => {
  it("fetches the page and reads its picture", async () => {
    const fetcher = vi.fn(async () => response(page(`<meta property="og:image" content="https://e.org/p.jpg">`)));
    await expect(findPoster(fetcher)("https://e.org/a")).resolves.toBe("https://e.org/p.jpg");
  });

  it("gives up quietly on a failed request, an error status or a page that is not HTML", async () => {
    await expect(findPoster(async () => Promise.reject(new Error("down")))("https://e.org/a")).resolves.toBe("");
    await expect(findPoster(async () => new Response("no", { status: 404 }))("https://e.org/a")).resolves.toBe("");
    await expect(findPoster(async () => response("%PDF", "application/pdf"))("https://e.org/a")).resolves.toBe("");
  });

  it("never asks for a page that is not https", async () => {
    const fetcher = vi.fn(async () => response(""));
    await expect(findPoster(fetcher)("http://e.org/a")).resolves.toBe("");
    await expect(findPoster(fetcher)("not a url")).resolves.toBe("");
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe("withPosters", () => {
  const input = {
    context: testContext(),
    period: "day" as const,
    window: { from: T0, to: T0 },
    sources: [],
    blockedHosts: [],
    now: T0,
  };

  const draftWith = (urls: readonly string[], imageUrl?: string): DigestDraft => ({
    headline: "h",
    summary: "s",
    sourceIds: [],
    sections: [
      {
        title: "t",
        items: urls.map((url) => ({
          title: url,
          url,
          sourceTitle: "",
          publishedAt: null,
          summary: "",
          relevance: "",
          tags: [],
          ...(imageUrl === undefined ? {} : { imageUrl }),
        })),
      },
    ],
  });

  const providing = (draft: DigestDraft) => ({ ...createMockProvider(), buildDigest: async () => ok(draft) });

  it("gives every item the picture of its own page", async () => {
    const find = async (url: string) => (url.endsWith("a") ? "https://e.org/a.jpg" : "");
    const result = await withPosters(providing(draftWith(["https://e.org/a", "https://e.org/b"])), find).buildDigest(input);

    if (!result.ok) throw new Error("expected ok");
    expect(result.value.sections[0]!.items.map((item) => item.imageUrl)).toEqual(["https://e.org/a.jpg", undefined]);
  });

  it("keeps a picture an item already has", async () => {
    const find = vi.fn(async () => "https://other/x.jpg");
    const result = await withPosters(providing(draftWith(["https://e.org/a"], "https://e.org/own.jpg")), find).buildDigest(input);

    if (!result.ok) throw new Error("expected ok");
    expect(result.value.sections[0]!.items[0]!.imageUrl).toBe("https://e.org/own.jpg");
    expect(find).not.toHaveBeenCalled();
  });
});
