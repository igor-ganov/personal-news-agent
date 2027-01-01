import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FeedProfile, FeedTopicProfile } from "@pna/core";
import { coworkerApp } from "../src/coworker/route.js";
import { feedApp } from "../src/feed/routes.js";
import { feedHandler, queueDueFeeds } from "../src/feed/store.js";
import { feedReportTool } from "../src/feed/report-tool.js";
import { createTestDatabase, TEST_ACCOUNT, type TestDatabase } from "./support/d1.js";

const NOW = Date.parse("2026-11-01T12:00:00.000Z");
const KEY = "coworker-key";
const hours = (n: number): number => n * 3_600_000;

const topic = (id: string, title: string): FeedTopicProfile => ({
  id,
  title,
  brief: `${title} brief`,
  focus: [],
  excludes: [],
  language: "ru",
  level: "intermediate",
});

const profile: FeedProfile = {
  version: 1,
  news: [topic("genoa", "Генуя"), topic("ukraine", "Война в Украине")],
  learning: [topic("psy", "Психология")],
};

const block = (text: string) => ({ kind: "paragraph", text, items: [], by: "", value: "" });
const story = (topicId: string, url: string) => ({
  topic_id: topicId,
  title: `${topicId} story`,
  url,
  source_title: "Source",
  published_at: "2026-11-01T09:00:00Z",
  gist: "gist",
  article: [block("a"), block("b"), block("c")],
  note: "",
  terms: [] as { term: string; explanation: string }[],
});
const result = (suffix: string) => ({
  news: [story("genoa", `https://genoa.example/${suffix}`), story("ukraine", `https://ua.example/${suffix}`)],
  learning: [
    {
      track_id: "psy",
      format: "article",
      title: `Lesson ${suffix}`,
      url: `https://psy.example/${suffix}`,
      source_title: "Psy",
      gist: "gist",
      article: [block("a"), block("b"), block("c")],
      concepts: [`concept ${suffix}`],
      builds_on: [],
      sources: [],
      note: "",
      terms: [],
    },
  ],
  gaps: [],
  lead: `https://ua.example/${suffix}`,
});

describe("feed end to end on the server", () => {
  let db: TestDatabase;

  const app = () => feedApp({ store: db, accountOf: async (token) => (token === "session" ? TEST_ACCOUNT : undefined), everyHours: 6 });
  const mcp = () =>
    coworkerApp({
      store: db,
      keys: [KEY],
      findPoster: async () => "",
      handlers: { feed: feedHandler(db, async () => "") },
      extraTools: [feedReportTool(db)],
    });
  const asApp = (path: string, init: RequestInit = {}) =>
    app().request(path, { ...init, headers: { authorization: "Bearer session", "content-type": "application/json" } });
  const tool = async (name: string, args: Record<string, unknown> = {}) => {
    const response = await mcp().request("/", {
      method: "POST",
      headers: { authorization: `Bearer ${KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
    });
    const body = await response.json();
    const text: string = body.result.content[0].text;
    return { text, isError: body.result.isError as boolean, json: () => JSON.parse(text) };
  };
  const runCoworker = async (suffix: string) => {
    const next = (await tool("next_job")).json();
    const submitted = await tool("submit_result", { job_id: next.job.id, result: result(suffix) });
    return { next, submitted };
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    db = createTestDatabase();
  });
  afterEach(() => vi.useRealTimers());

  it("refuses a caller without a session", async () => {
    expect((await app().request("/")).status).toBe(401);
  });

  it("orders the first run when the profile arrives, and the coworker is briefed with the quotas", async () => {
    const put = await asApp("/profile", { method: "PUT", body: JSON.stringify(profile) });
    expect((await put.json()).status.pending).toBe("queued");
    const next = (await tool("next_job")).json();
    expect(next.job.kind).toBe("feed");
    expect(next.job.instructions).toContain("id: genoa · Генуя");
    expect(next.job.instructions).toContain("quota: 2");
    expect(next.job.instructions).toContain("Психология");
  });

  it("stores an accepted run and serves it newest first, with filters", async () => {
    await asApp("/profile", { method: "PUT", body: JSON.stringify(profile) });
    const { submitted } = await runCoworker("1");
    expect(submitted.isError).toBe(false);
    const feed = await (await asApp("/")).json();
    expect(feed.items).toHaveLength(3);
    expect(feed.status).toMatchObject({ pending: "none", lastRunAt: new Date(NOW).toISOString() });
    const learning = await (await asApp("/?kind=learning")).json();
    expect(learning.items.map((i: { title: string }) => i.title)).toEqual(["Lesson 1"]);
    const genoa = await (await asApp("/?topic=genoa")).json();
    expect(genoa.items.map((i: { topicTitle: string }) => i.topicTitle)).toEqual(["Генуя"]);
    const one = await (await asApp(`/${genoa.items[0].id}`)).json();
    expect(one.item.article).toHaveLength(3);
  });

  it("stores notes, terms and the lead, numbers the editions, and serves older items without them (NT-3, ED-1)", async () => {
    await asApp("/profile", { method: "PUT", body: JSON.stringify(profile) });
    const next = (await tool("next_job")).json();
    const base = result("1");
    const withMargins = {
      ...base,
      news: [
        { ...base.news[0]!, note: "Паромы могут встать", terms: [{ term: "gist", explanation: "The short version." }] },
        base.news[1]!,
      ],
    };
    expect((await tool("submit_result", { job_id: next.job.id, result: withMargins })).isError).toBe(false);
    const feed = await (await asApp("/")).json();
    const genoa = feed.items.find((i: { topicId: string }) => i.topicId === "genoa");
    const ukraine = feed.items.find((i: { topicId: string }) => i.topicId === "ukraine");
    expect(genoa).toMatchObject({ note: "Паромы могут встать", terms: [{ term: "gist", explanation: "The short version." }] });
    expect(genoa.lead).toBeUndefined();
    expect(ukraine).toMatchObject({ lead: true });
    expect(ukraine.note).toBeUndefined();
    expect(ukraine.terms).toBeUndefined();
    expect(feed.status.edition).toBe(1);
    const one = await (await asApp(`/${genoa.id}`)).json();
    expect(one.item.note).toBe("Паромы могут встать");
  });

  it("does not order a new run before it is due, then does, and the next brief lists what was shown", async () => {
    await asApp("/profile", { method: "PUT", body: JSON.stringify(profile) });
    await runCoworker("1");
    vi.setSystemTime(NOW + hours(2));
    expect(await queueDueFeeds(db, 6)).toBe(0);
    vi.setSystemTime(NOW + hours(7));
    expect(await queueDueFeeds(db, 6)).toBe(1);
    const next = (await tool("next_job")).json();
    expect(next.job.instructions).toContain("genoa.example/1");
    expect(next.job.instructions).toContain("COVERED: concept 1");
    const repeat = await tool("submit_result", { job_id: next.job.id, result: result("1") });
    expect(repeat.isError).toBe(true);
    expect(repeat.text).toContain("already shown");
  });

  it("lets the owner order a run at once, still one at a time", async () => {
    await asApp("/profile", { method: "PUT", body: JSON.stringify(profile) });
    await runCoworker("1");
    const first = await (await asApp("/refresh", { method: "POST" })).json();
    const second = await (await asApp("/refresh", { method: "POST" })).json();
    expect(first.status.pending).toBe("queued");
    expect(second.status.pending).toBe("queued");
    expect(db.sqlite.prepare("SELECT COUNT(*) AS n FROM jobs WHERE kind = 'feed' AND status = 'queued'").get()).toEqual({ n: 1 });
  });

  it("reports balance, freshness, repeats and new concepts per run", async () => {
    await asApp("/profile", { method: "PUT", body: JSON.stringify(profile) });
    await runCoworker("1");
    vi.setSystemTime(NOW + hours(7));
    await queueDueFeeds(db, 6);
    await runCoworker("2");
    const report = (await tool("feed_report", { runs: 5 })).json();
    expect(report.runs).toHaveLength(2);
    expect(report.runs[1]).toMatchObject({
      newsPerTopic: { genoa: 1, ukraine: 1 },
      largestTopicShare: 0.5,
      repeats: 0,
      learning: { psy: { newConcepts: ["concept 2"] } },
      notes: 0,
      terms: 0,
    });
    expect(report.runs[0].medianNewsAgeHours).toBe(3);
  });
});
