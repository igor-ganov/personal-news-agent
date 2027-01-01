import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toDigestDraft, digestSchema } from "@pna/agent";
import { failStuckJobs, findJobById, MAX_ATTEMPTS, pendingJobs } from "../src/jobs/db.js";
import { coworkerApp, type CoworkerDeps } from "../src/coworker/route.js";
import { createTestDatabase, type TestDatabase } from "./support/d1.js";

const NOW = Date.parse("2026-11-01T12:00:00.000Z");
const KEY = "k".repeat(43);
const minutes = (n: number): number => n * 60_000;

const digestInput = {
  context: {
    topic: {
      id: "t1",
      parentId: null,
      title: "Genoa",
      brief: "City news",
      focusAreas: [],
      excludes: [],
      language: "ru",
      level: "intermediate",
      createdAt: "2026-10-01T00:00:00.000Z",
      updatedAt: "2026-10-01T00:00:00.000Z",
    },
    path: [],
    focusAreas: [],
    excludes: [],
    language: "ru",
    level: "intermediate",
  },
  period: "day",
  window: { from: "2026-10-31T12:00:00.000Z", to: "2026-11-01T12:00:00.000Z" },
  sources: [],
  blockedHosts: [],
  now: "2026-11-01T12:00:00.000Z",
};

const answer = {
  headline: "Top",
  summary: "Short",
  sections: [
    {
      title: "Section",
      items: [
        {
          title: "Story",
          url: "https://example.com/a",
          source_title: "Example",
          published_at: "2026-11-01",
          summary: "Gist",
          relevance: "Why",
          tags: [],
          article: [{ kind: "paragraph", text: "Body", items: [], by: "", value: "" }],
        },
      ],
    },
  ],
};

const queue = (db: TestDatabase, id: string, kind: string, input: unknown, createdAt: number): void => {
  db.sqlite
    .prepare(
      `INSERT INTO jobs (id, account_id, task_key, kind, input, status, attempts, created_at, updated_at)
       VALUES (?, 'acc', ?, ?, ?, 'queued', 0, ?, ?)`,
    )
    .run(id, `${kind}:${id}`, kind, JSON.stringify(input), new Date(createdAt).toISOString(), new Date(createdAt).toISOString());
};

interface RpcAnswer {
  readonly status: number;
  readonly body: { result?: { content?: { text: string }[]; isError?: boolean; tools?: { name: string }[] }; error?: { code: number } };
}

describe("coworker MCP", () => {
  let db: TestDatabase;
  let deps: CoworkerDeps;

  const rpc = async (method: string, params: Record<string, unknown> = {}, key = KEY): Promise<RpcAnswer> => {
    const response = await coworkerApp(deps).request("/", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
    return { status: response.status, body: response.status === 200 ? await response.json() : {} };
  };
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const reply = await rpc("tools/call", { name, arguments: args });
    const text = reply.body.result?.content?.[0]?.text ?? "";
    return { text, isError: reply.body.result?.isError ?? false, json: () => JSON.parse(text) };
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    db = createTestDatabase();
    deps = { store: db, keys: [KEY], findPoster: async () => "https://example.com/poster.jpg" };
  });
  afterEach(() => vi.useRealTimers());

  it("refuses a wrong or missing key with 401", async () => {
    expect((await rpc("ping", {}, "wrong")).status).toBe(401);
    deps = { ...deps, keys: [] };
    expect((await rpc("ping", {}, "")).status).toBe(401);
  });

  it("accepts the previous key during a rotation", async () => {
    deps = { ...deps, keys: ["new-key-value", KEY] };
    expect((await rpc("ping")).status).toBe(200);
  });

  it("initialises and lists the job tools", async () => {
    const init = await rpc("initialize", { protocolVersion: "2025-06-18" });
    expect(init.body.result).toMatchObject({ protocolVersion: "2025-06-18", capabilities: { tools: {} } });
    const names = (await rpc("tools/list")).body.result?.tools?.map((tool) => tool.name);
    expect(names).toEqual(expect.arrayContaining(["next_job", "report_progress", "submit_result", "fail_job"]));
  });

  it("says the queue is empty so the run can end", async () => {
    const next = await call("next_job");
    expect(next.isError).toBe(false);
    expect(next.json()).toEqual({ message: expect.stringContaining("No jobs") });
  });

  it("hands out a job with its brief and leases it", async () => {
    queue(db, "j1", "digest", digestInput, NOW - minutes(5));
    const next = (await call("next_job")).json();
    expect(next.job).toMatchObject({ id: "j1", kind: "digest", searches: 8 });
    expect(next.job.instructions).toContain("Genoa");
    expect(next.job.output_schema).toMatchObject({ type: "object" });

    // Leased: an old heartbeat does not make it claimable while the lease runs.
    vi.setSystemTime(NOW + minutes(30));
    expect(await pendingJobs(db)).toEqual([]);
    expect(await failStuckJobs(db)).toBe(0);
    // An abandoned lease puts it back in the queue.
    vi.setSystemTime(NOW + minutes(50));
    expect((await pendingJobs(db)).map((row) => row.id)).toEqual(["j1"]);
  });

  it("gives feed jobs precedence over older work", async () => {
    queue(db, "old", "digest", digestInput, NOW - minutes(60));
    queue(db, "feed", "feed", {}, NOW - minutes(1));
    deps = { ...deps, handlers: { feed: { brief: () => ({ instructions: "feed" }), accept: async () => ({ ok: true, value: {} }) } } };
    expect((await call("next_job")).json().job.id).toBe("feed");
  });

  it("refuses an answer off the schema and keeps the job claimed", async () => {
    queue(db, "j1", "digest", digestInput, NOW);
    await call("next_job");
    const refused = await call("submit_result", { job_id: "j1", result: { headline: "h" } });
    expect(refused.isError).toBe(true);
    expect(refused.text).toContain("summary");
    expect((await findJobById(db, "j1"))?.status).toBe("running");
  });

  it("completes a job with the same result the API path stores, posters included", async () => {
    queue(db, "j1", "digest", digestInput, NOW);
    await call("next_job");
    const done = await call("submit_result", { job_id: "j1", result: answer });
    expect(done.isError).toBe(false);
    const row = await findJobById(db, "j1");
    expect(row?.status).toBe("done");
    const draft = toDigestDraft(digestSchema.parse(answer));
    const withPoster = {
      ...draft,
      sections: draft.sections.map((s) => ({ ...s, items: s.items.map((i) => ({ ...i, imageUrl: "https://example.com/poster.jpg" })) })),
    };
    expect(JSON.parse(row?.result ?? "{}")).toEqual(JSON.parse(JSON.stringify(withPoster)));
  });

  it("refuses to submit for a job it does not hold", async () => {
    queue(db, "j1", "digest", digestInput, NOW);
    const refused = await call("submit_result", { job_id: "j1", result: answer });
    expect(refused.isError).toBe(true);
    expect((await findJobById(db, "j1"))?.status).toBe("queued");
  });

  it("stores progress notes and renews the lease", async () => {
    queue(db, "j1", "digest", digestInput, NOW);
    await call("next_job");
    vi.setSystemTime(NOW + minutes(40));
    await call("report_progress", { job_id: "j1", note: "Reading sources" });
    vi.setSystemTime(NOW + minutes(60));
    expect(await pendingJobs(db)).toEqual([]);
    expect(JSON.parse((await findJobById(db, "j1"))?.progress ?? "{}")).toMatchObject({ stage: "writing", item: "Reading sources" });
  });

  it("ends a job as failed with the reason", async () => {
    queue(db, "j1", "digest", digestInput, NOW);
    await call("next_job");
    await call("fail_job", { job_id: "j1", reason: "Nothing found" });
    expect(await findJobById(db, "j1")).toMatchObject({ status: "failed", error_message: "Nothing found" });
  });

  it("fails a job whose leases ran out three times", async () => {
    queue(db, "j1", "digest", digestInput, NOW);
    for (let round = 0; round < MAX_ATTEMPTS; round += 1) {
      vi.setSystemTime(NOW + round * minutes(50));
      expect((await call("next_job")).json().job?.id).toBe("j1");
    }
    vi.setSystemTime(NOW + MAX_ATTEMPTS * minutes(50));
    expect(await failStuckJobs(db)).toBe(1);
    expect((await findJobById(db, "j1"))?.error_message).toContain("Коворкер");
  });
});

describe("engine switch", () => {
  it("keeps the cron off the queue when the coworker runs it", async () => {
    const { cronRunsJobs } = await import("../src/jobs/runner.js");
    expect(cronRunsJobs({ GENERATOR: "coworker" })).toBe(false);
    expect(cronRunsJobs({})).toBe(true);
    expect(cronRunsJobs({ GENERATOR: "mock" })).toBe(true);
  });
});


describe("cron runner and feed jobs", () => {
  it("leaves feed jobs to the coworker", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    const db = createTestDatabase();
    queue(db, "feed", "feed", {}, NOW);
    queue(db, "j1", "digest", digestInput, NOW + 1);
    expect((await pendingJobs(db)).map((row) => row.id)).toEqual(["j1"]);
    vi.useRealTimers();
  });
});
