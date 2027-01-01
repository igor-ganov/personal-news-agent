import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FeedProfile, FeedTopicProfile } from "@pna/core";
import { coworkerApp } from "../src/coworker/route.js";
import { feedApp } from "../src/feed/routes.js";
import { feedHandler } from "../src/feed/store.js";
import { claimNextForCoworker, pendingJobs } from "../src/jobs/db.js";
import { recapReportTool } from "../src/recaps/report-tool.js";
import { recapsApp } from "../src/recaps/routes.js";
import { queueDueRecaps, queueRecap, recapHandler } from "../src/recaps/store.js";
import { createTestDatabase, TEST_ACCOUNT, type TestDatabase } from "./support/d1.js";

const NOW = Date.parse("2027-01-01T12:00:00.000Z");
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

const block = (i: number) => ({ kind: i % 3 === 1 ? "heading" : "paragraph", text: `Часть ${i}`, items: [], by: "", value: "" });
const recapResult = (topicId: string, over: Record<string, unknown> = {}) => ({
  topic_id: topicId,
  year: 2026,
  title: `${topicId}: год`,
  gist: `Главное о ${topicId}`,
  article: Array.from({ length: 9 }, (_, i) => block(i)),
  timeline: [
    { month: 2, text: "Февраль" },
    { month: 9, text: "Сентябрь" },
  ],
  sources: [1, 2, 3, 4, 5].map((n) => ({ title: `Источник ${n}`, url: `https://s${n}.example/${topicId}`, published_at: "2026-05-0" + n })),
  ...over,
});

describe("year recaps on the server", () => {
  let db: TestDatabase;

  const session = (token: string) => (token === "session" ? TEST_ACCOUNT : token === "other" ? "acc-2" : undefined);
  const feed = () =>
    feedApp({ store: db, accountOf: async (t) => session(t), everyHours: 12, afterProfile: (id) => queueRecap(db, id).then(() => undefined) });
  const recaps = () => recapsApp({ store: db, accountOf: async (t) => session(t) });
  const mcp = () =>
    coworkerApp({
      store: db,
      keys: [KEY],
      findPoster: async () => "",
      handlers: { feed: feedHandler(db, async () => ""), recap: recapHandler(db) },
      extraTools: [recapReportTool(db)],
    });
  const as = (app: { request: (path: string, init: RequestInit) => Response | Promise<Response> }, token = "session") =>
    (path: string, init: RequestInit = {}) =>
      app.request(path, { ...init, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" } });
  const list = async (token = "session") => (await as(recaps(), token)("/")).json();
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
  const putProfile = (p: FeedProfile = profile) => as(feed())("/profile", { method: "PUT", body: JSON.stringify(p) });
  const liveRecapJobs = () =>
    db.sqlite.prepare("SELECT COUNT(*) AS n FROM jobs WHERE kind = 'recap' AND status IN ('queued','running')").get();
  const claimRecap = async () => (await tool("next_job", { kind: "recap" })).json().job;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    db = createTestDatabase();
    db.sqlite.prepare("INSERT INTO accounts (id, created_at) VALUES (?, ?)").run("acc-2", "2026-01-01T00:00:00.000Z");
  });
  afterEach(() => vi.useRealTimers());

  it("refuses a caller without a session", async () => {
    expect((await recaps().request("/")).status).toBe(401);
  });

  it("lists every profile topic for the past year, queued, once the profile arrives, with one recap job at a time", async () => {
    expect(await list()).toEqual({ year: 2026, recaps: [] });
    await putProfile();
    const answer = await list();
    expect(answer.year).toBe(2026);
    expect(answer.recaps.map((r: { topicId: string; status: string }) => [r.topicId, r.status])).toEqual([
      ["genoa", "queued"],
      ["ukraine", "queued"],
      ["psy", "queued"],
    ]);
    expect(liveRecapJobs()).toEqual({ n: 1 });
  });

  it("hands feed jobs to the coworker first, and a recap job only when asked for that kind or when no feed waits", async () => {
    await putProfile();
    expect((await tool("next_job")).json().job.kind).toBe("feed");
    const recap = await claimRecap();
    expect(recap.kind).toBe("recap");
    expect(recap.instructions).toContain("TOPIC: id: genoa · Генуя");
    expect(recap.instructions).toContain("YEAR: 2026");
    expect((await tool("next_job", { kind: "recap" })).json().message).toMatch(/No jobs/);
  });

  it("says a recap is being written while the coworker holds it", async () => {
    await putProfile();
    await claimRecap();
    expect((await list()).recaps[0]).toMatchObject({ topicId: "genoa", status: "writing" });
  });

  it("refuses a short, badly sourced recap with every problem, and stores a good one, then queues the next topic", async () => {
    await putProfile();
    const job = await claimRecap();
    const refused = await tool("submit_result", {
      job_id: job.id,
      result: recapResult("genoa", { year: 2025, article: [block(0)], sources: [] }),
    });
    expect(refused.isError).toBe(true);
    expect(refused.text).toContain("year 2025");
    expect(refused.text).toContain("at least 8 blocks");
    expect(refused.text).toContain("at least 5 distinct https sources");

    const accepted = await tool("submit_result", { job_id: job.id, result: recapResult("genoa") });
    expect(accepted.isError).toBe(false);

    const { recaps: entries } = await list();
    expect(entries[0]).toMatchObject({ topicId: "genoa", status: "ready", title: "genoa: год", gist: "Главное о genoa", year: 2026 });
    expect(entries[0].writtenAt).toBe(new Date(NOW).toISOString());
    expect(entries[1]).toMatchObject({ topicId: "ukraine", status: "queued" });
    expect(liveRecapJobs()).toEqual({ n: 1 });
    expect((await claimRecap()).instructions).toContain("id: ukraine");

    const one = await (await as(recaps())(`/${entries[0].id}`)).json();
    expect(one.recap).toMatchObject({ topicId: "genoa", topicTitle: "Генуя", angle: "news", year: 2026 });
    expect(one.recap.article).toHaveLength(9);
    expect(one.recap.timeline).toEqual([
      { month: 2, text: "Февраль" },
      { month: 9, text: "Сентябрь" },
    ]);
    expect(one.recap.sources[0]).toEqual({ title: "Источник 1", url: "https://s1.example/genoa", publishedAt: "2026-05-01T00:00:00.000Z" });
  });

  it("keeps a written recap when its topic leaves the profile, and never shows it to another account", async () => {
    await putProfile();
    await tool("submit_result", { job_id: (await claimRecap()).id, result: recapResult("genoa") });
    await putProfile({ ...profile, news: [topic("ukraine", "Война в Украине")] });
    const { recaps: entries } = await list();
    expect(entries.map((r: { topicId: string }) => r.topicId)).toEqual(["ukraine", "psy", "genoa"]);
    expect((await as(recaps(), "other")(`/${entries[2].id}`)).status).toBe(404);
    expect((await as(recaps())("/missing")).status).toBe(404);
  });

  it("the hourly tick queues what is missing, waits a day after a failure, and stops when all are written", async () => {
    await putProfile();
    const first = await claimRecap();
    await tool("fail_job", { job_id: first.id, reason: "Нет источников" });
    expect(await queueDueRecaps(db)).toBe(0);
    expect((await claimRecap()).instructions).toContain("id: ukraine");
    vi.setSystemTime(NOW + hours(1));
    expect(await queueDueRecaps(db)).toBe(0);

    await db.sqlite.exec("UPDATE jobs SET status = 'failed', finished_at = '2027-01-01T12:30:00.000Z' WHERE status = 'running'");
    vi.setSystemTime(NOW + hours(2));
    expect(await queueDueRecaps(db)).toBe(1);
    expect((await claimRecap()).instructions).toContain("id: psy");
    await db.sqlite.exec("UPDATE jobs SET status = 'failed', finished_at = '2027-01-01T14:00:00.000Z' WHERE status = 'running'");

    vi.setSystemTime(NOW + hours(25));
    expect(await queueDueRecaps(db)).toBe(1);
    const retry = await claimRecap();
    expect(retry.instructions).toContain("id: genoa");
    await tool("submit_result", { job_id: retry.id, result: recapResult("genoa") });
  });

  it("stops saying a recap is being written once the coworker's lease ran out", async () => {
    await putProfile();
    await claimRecap();
    vi.setSystemTime(NOW + hours(1));
    expect((await list()).recaps[0]).toMatchObject({ topicId: "genoa", status: "queued" });
  });

  it("says a topic that failed will be tried again later, and moves on to the next topic at once", async () => {
    await putProfile();
    await tool("fail_job", { job_id: (await claimRecap()).id, reason: "Нет источников" });
    const { recaps: entries } = await list();
    expect(entries[0]).toMatchObject({ topicId: "genoa", status: "failed" });
    expect((await claimRecap()).instructions).toContain("id: ukraine");
  });

  it("hands recaps to the coworker after every other kind of job", async () => {
    await putProfile();
    await tool("next_job", { kind: "feed" });
    db.sqlite
      .prepare("INSERT INTO jobs (id, account_id, task_key, kind, input, meta, status, attempts, created_at, updated_at) VALUES ('d1', ?, 'digest:x', 'digest', '{}', '{}', 'queued', 0, ?, ?)")
      .run(TEST_ACCOUNT, "2027-01-01T12:30:00.000Z", "2027-01-01T12:30:00.000Z");
    expect((await claimNextForCoworker(db))?.kind).toBe("digest");
    expect((await claimNextForCoworker(db))?.kind).toBe("recap");
  });

  it("never rewrites a written recap when a second job for the same topic and year is accepted", async () => {
    await putProfile();
    await tool("submit_result", { job_id: (await claimRecap()).id, result: recapResult("genoa") });
    const second = db.sqlite.prepare("SELECT input FROM jobs WHERE kind = 'recap' AND status = 'done'").get() as { input: string };
    db.sqlite.exec("DELETE FROM jobs WHERE kind = 'recap' AND status = 'queued'");
    db.sqlite
      .prepare("INSERT INTO jobs (id, account_id, task_key, kind, input, meta, status, attempts, created_at, updated_at) VALUES ('again', ?, 'recap', 'recap', ?, '{}', 'queued', 0, ?, ?)")
      .run(TEST_ACCOUNT, second.input, "2027-01-01T12:00:00.000Z", "2027-01-01T12:00:00.000Z");
    const again = await claimRecap();
    await tool("submit_result", { job_id: again.id, result: recapResult("genoa", { title: "Другой текст" }) });
    expect((await list()).recaps[0]).toMatchObject({ topicId: "genoa", title: "genoa: год" });
  });

  it("drops a recap job of the old year that never started when the new year comes", async () => {
    vi.setSystemTime(Date.parse("2026-12-31T23:59:00.000Z"));
    await putProfile();
    vi.setSystemTime(Date.parse("2027-01-01T00:01:00.000Z"));
    expect(await queueDueRecaps(db)).toBe(1);
    const job = await claimRecap();
    expect(job.instructions).toContain("YEAR: 2026");
    expect((await tool("next_job", { kind: "recap" })).json().message).toMatch(/No jobs/);
  });

  it("shows a listed topic under its current name", async () => {
    await putProfile();
    await tool("submit_result", { job_id: (await claimRecap()).id, result: recapResult("genoa") });
    await putProfile({ ...profile, news: [topic("genoa", "Генуя и Лигурия"), topic("ukraine", "Война в Украине")] });
    expect((await list()).recaps[0]).toMatchObject({ topicId: "genoa", topicTitle: "Генуя и Лигурия", status: "ready" });
  });

  it("orders the next missing recap on refresh and answers the list", async () => {
    await putProfile();
    await db.sqlite.exec("DELETE FROM jobs WHERE kind = 'recap'");
    const refreshed = await as(recaps())("/refresh", { method: "POST" });
    expect(refreshed.status).toBe(202);
    expect((await refreshed.json()).recaps).toHaveLength(3);
    expect(liveRecapJobs()).toEqual({ n: 1 });
  });

  it("never hands a recap to the cron, which has no web research", async () => {
    await putProfile();
    expect((await pendingJobs(db)).map((row) => row.kind)).toEqual([]);
  });

  it("reports each recap's length, sources and months, and what is still missing", async () => {
    await putProfile();
    await tool("submit_result", { job_id: (await claimRecap()).id, result: recapResult("genoa") });
    const report = (await tool("recap_report")).json();
    expect(report.year).toBe(2026);
    expect(report.recaps).toEqual([
      expect.objectContaining({ topicId: "genoa", year: 2026, blocks: 9, sources: 5, sourcesInYear: 5, timelineMonths: [2, 9] }),
    ]);
    expect(report.recaps[0].words).toBeGreaterThan(10);
    expect(report.missing).toEqual([{ accountId: TEST_ACCOUNT, topics: ["ukraine", "psy"] }]);
  });
});
