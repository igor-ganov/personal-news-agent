import { feedProfile, instantOf } from "@pna/core";
import { describe, expect, it } from "vitest";
import { createFeedClient, readFeedItem } from "./feed.js";
import { createTransport } from "./transport.js";

const NOW = instantOf("2027-01-01T10:00:00.000Z");

interface Seen {
  readonly url: string;
  readonly method: string;
  readonly body: unknown;
  readonly auth: string;
}

const serving = (answer: unknown, status = 200) => {
  const seen: Seen[] = [];
  const transport = createTransport({
    baseUrl: "https://api.example",
    fetch: async (url, init) => {
      const headers = new Headers(init?.headers);
      seen.push({
        url,
        method: init?.method ?? "GET",
        body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
        auth: headers.get("Authorization") ?? "",
      });
      return Response.json(answer, { status });
    },
  });
  return { client: createFeedClient(transport, () => NOW), seen };
};

const item = (over: Record<string, unknown> = {}) => ({
  id: "f1",
  kind: "news",
  topicId: "topic_1",
  topicTitle: "Италия",
  title: "Заголовок",
  url: "https://example.org/a",
  sourceTitle: "Example",
  publishedAt: "2027-01-01T08:00:00.000Z",
  gist: "Суть",
  article: [{ kind: "paragraph", text: "Текст" }],
  concepts: [],
  buildsOn: [],
  sources: [],
  addedAt: "2027-01-01T09:00:00.000Z",
  ...over,
});

describe("createFeedClient.list", () => {
  it("asks with the token and every filter, and reads the items and the status", async () => {
    const { client, seen } = serving({
      items: [item()],
      status: { lastRunAt: "2027-01-01T09:00:00.000Z", nextRunAt: "2027-01-01T15:00:00.000Z", pending: "queued" },
    });

    const page = await client.list("tok", { kind: "learning", topic: "topic 1", since: instantOf("2026-12-30T00:00:00.000Z") });

    expect(seen[0]?.url).toBe(
      "https://api.example/feed?kind=learning&topic=topic+1&since=2026-12-30T00%3A00%3A00.000Z",
    );
    expect(seen[0]?.auth).toBe("Bearer tok");
    if (!page.ok) throw new Error("expected ok");
    expect(page.value.items).toHaveLength(1);
    expect(page.value.items[0]).toMatchObject({ id: "f1", kind: "news", publishedAt: "2027-01-01T08:00:00.000Z" });
    expect(page.value.status).toEqual({
      lastRunAt: "2027-01-01T09:00:00.000Z",
      nextRunAt: "2027-01-01T15:00:00.000Z",
      pending: "queued",
    });
  });

  it("asks for the whole feed without a query string", async () => {
    const { client, seen } = serving({ items: [], status: {} });
    await client.list("tok", {});
    expect(seen[0]?.url).toBe("https://api.example/feed");
  });

  it("drops items it cannot read instead of passing them on half-typed", async () => {
    const { client } = serving({
      items: [item(), item({ id: 7 }), item({ kind: "rumour" }), item({ addedAt: "yesterday" }), "junk"],
      status: { pending: "exploded" },
    });

    const page = await client.list("tok", {});

    if (!page.ok) throw new Error("expected ok");
    expect(page.value.items.map((one) => one.id)).toEqual(["f1"]);
    expect(page.value.status).toEqual({ nextRunAt: NOW, pending: "none" });
  });

  it("passes a server failure on as it is", async () => {
    const { client } = serving({ code: "unauthorized", message: "Нужно войти" }, 401);
    const page = await client.list("tok", {});
    expect(page.ok).toBe(false);
  });
});

describe("readFeedItem", () => {
  it("keeps what a learning compilation carries and drops blocks of unknown kinds", () => {
    const read = readFeedItem(
      item({
        kind: "learning",
        url: "",
        publishedAt: undefined,
        format: "compilation",
        concepts: ["Контекст", 3],
        buildsOn: ["Промпты"],
        sources: [{ title: "A", url: "https://a.example" }, { title: "broken" }],
        article: [{ kind: "heading", text: "Раздел" }, { kind: "video", src: "x" }, { kind: "points", items: ["1", 2] }],
        imageUrl: "",
      }),
    );

    expect(read).toEqual({
      id: "f1",
      kind: "learning",
      topicId: "topic_1",
      topicTitle: "Италия",
      title: "Заголовок",
      url: "",
      sourceTitle: "Example",
      gist: "Суть",
      article: [
        { kind: "heading", text: "Раздел" },
        { kind: "points", items: ["1"] },
      ],
      format: "compilation",
      concepts: ["Контекст"],
      buildsOn: ["Промпты"],
      sources: [{ title: "A", url: "https://a.example" }],
      addedAt: "2027-01-01T09:00:00.000Z",
    });
  });
});

describe("notes, terms, lead and the edition number (NT-3, ED-1)", () => {
  it("reads them when present and well formed", () => {
    const read = readFeedItem(item({ note: "Why", terms: [{ term: "a", explanation: "b" }, { term: 1 }, "x"], lead: true }));
    expect(read).toMatchObject({ note: "Why", terms: [{ term: "a", explanation: "b" }], lead: true });
  });

  it("leaves them out when absent, empty or malformed", () => {
    const read = readFeedItem(item({ note: "", terms: "nope", lead: "yes" }));
    expect(read && "note" in read).toBe(false);
    expect(read && "terms" in read).toBe(false);
    expect(read && "lead" in read).toBe(false);
  });

  it("reads the edition number from the status, only a positive integer", async () => {
    const { client } = serving({ items: [], status: { nextRunAt: NOW, pending: "none", edition: 48 } });
    const page = await client.list("t", {});
    expect(page.ok && page.value.status.edition).toBe(48);
    const bad = serving({ items: [], status: { nextRunAt: NOW, pending: "none", edition: "48" } });
    const other = await bad.client.list("t", {});
    expect(other.ok && "edition" in other.value.status).toBe(false);
  });
});

describe("createFeedClient — profile, one item, refresh", () => {
  it("puts the profile and reads the status it answers", async () => {
    const { client, seen } = serving({ status: { nextRunAt: "2027-01-01T10:00:00.000Z", pending: "queued" } });
    const profile = feedProfile({});

    const status = await client.putProfile("tok", profile);

    expect(seen[0]).toMatchObject({ url: "https://api.example/feed/profile", method: "PUT", body: profile });
    expect(status).toEqual({ ok: true, value: { nextRunAt: "2027-01-01T10:00:00.000Z", pending: "queued" } });
  });

  it("reads one item by its escaped id", async () => {
    const { client, seen } = serving({ item: item({ id: "a/b" }) });
    const one = await client.item("tok", "a/b");
    expect(seen[0]?.url).toBe("https://api.example/feed/a%2Fb");
    expect(one.ok && one.value.id).toBe("a/b");
  });

  it("refuses an item answer it cannot read", async () => {
    const { client } = serving({ item: { id: "x" } });
    const one = await client.item("tok", "x");
    expect(one.ok).toBe(false);
  });

  it("orders a run with a POST", async () => {
    const { client, seen } = serving({ status: { nextRunAt: "2027-01-01T10:00:00.000Z", pending: "queued" } }, 202);
    const status = await client.refresh("tok");
    expect(seen[0]).toMatchObject({ url: "https://api.example/feed/refresh", method: "POST" });
    expect(status.ok && status.value.pending).toBe("queued");
  });
});
