import type { ContentProvider } from "@pna/agent";
import { digestsOfTopic, feedBatches, instantOf, type DigestDraft, type TopicId } from "@pna/core";
import { describe, expect, it, vi } from "vitest";
import { failingProvider, harness, produced } from "../testing/harness.js";
import { DIGEST_HISTORY, digestTaskKey, generateDigest, generateFeed } from "./digests.js";
import { addSourceByHand, changeSourceStatus } from "./sources.js";
import { addTopic } from "./topics.js";

const draft: DigestDraft = {
  headline: "Заголовок",
  summary: "Выжимка",
  sections: [
    {
      title: "Релизы",
      items: [
        {
          title: "vLLM 0.9",
          url: "https://blog.vllm.ai/x",
          sourceTitle: "vLLM",
          publishedAt: null,
          summary: "что вышло",
          relevance: "важно",
          tags: [],
        },
      ],
    },
  ],
  sourceIds: [],
};

const digesting = (): ContentProvider & { calls: any[] } => {
  const calls: any[] = [];
  return {
    calls,
    id: "stub",
    discoverSources: async () => ({ ok: true, value: [] }),
    buildDigest: vi.fn(async (input) => {
      calls.push(input);
      return { ok: true as const, value: draft };
    }),
    draftProgram: async () => ({ ok: false, error: { kind: "unknown", message: "" } }),
    writeLesson: async () => ({ ok: false, error: { kind: "unknown", message: "" } }),
    buildQuiz: async () => ({ ok: false, error: { kind: "unknown", message: "" } }),
    suggest: async () => ({ ok: false, error: { kind: "unknown", message: "" } }),
    proposeSetup: async () => ({ ok: false, error: { kind: "unknown", message: "" } }),
  } as ContentProvider & { calls: any[] };
};

const withTopic = (provider: ContentProvider) => {
  const h = harness({ provider });
  const created = addTopic(h.ctx, { parentId: null, title: "Инференс" });
  if (!created.ok) throw new Error("expected ok");
  return { ...h, topicId: created.value.id };
};

describe("generateDigest", () => {
  it("stores the digest under the topic, named by the length of its window", async () => {
    const { ctx, state, topicId } = withTopic(digesting());
    const result = await generateDigest(ctx, { topicId });

    if (!result.ok) throw new Error("expected ok");
    expect(produced(result.value)).toMatchObject({ headline: "Заголовок" });
    expect(digestsOfTopic(state().digests, topicId)[0]).toMatchObject({
      topicId,
      period: "day",
      headline: "Заголовок",
    });
  });

  it("gathers news since the end of the last digest, a day back the first time, or since a chosen moment", async () => {
    const provider = digesting();
    const { ctx, topicId } = withTopic(provider);

    await generateDigest(ctx, { topicId });
    expect(provider.calls[0].window).toEqual({
      from: "2026-08-21T10:00:00.000Z",
      to: "2026-08-22T10:00:00.000Z",
    });

    await generateDigest(ctx, { topicId, since: instantOf("2026-08-15T00:00:00Z") });
    expect(provider.calls[1].window).toEqual({
      from: "2026-08-15T00:00:00.000Z",
      to: "2026-08-22T10:00:00.000Z",
    });
    expect(provider.calls[1].period).toBe("week");
  });

  it("feeds only active sources and blocks the blacklisted hosts", async () => {
    const provider = digesting();
    const { ctx, topicId } = withTopic(provider);

    const active = addSourceByHand(ctx, topicId, { title: "A", url: "a.example/feed" });
    const muted = addSourceByHand(ctx, topicId, { title: "B", url: "b.example/feed" });
    const banned = addSourceByHand(ctx, topicId, { title: "C", url: "c.example/feed" });
    if (!active.ok || !muted.ok || !banned.ok) throw new Error("expected ok");
    changeSourceStatus(ctx, muted.value.id, "muted");
    changeSourceStatus(ctx, banned.value.id, "blacklisted");

    await generateDigest(ctx, { topicId });

    expect(provider.calls[0].sources.map((s: { title: string }) => s.title)).toEqual(["A"]);
    expect(provider.calls[0].blockedHosts).toEqual(["c.example"]);
  });

  it("records which sources the digest was built from", async () => {
    const { ctx, state, topicId } = withTopic(digesting());
    const source = addSourceByHand(ctx, topicId, { title: "A", url: "a.example/feed" });
    if (!source.ok) throw new Error("expected ok");

    const result = await generateDigest(ctx, { topicId });
    if (!result.ok) throw new Error("expected ok");
    expect(digestsOfTopic(state().digests, topicId)[0]?.sourceIds).toEqual([source.value.id]);
  });

  it("adds to the history instead of replacing what is there", async () => {
    const { ctx, state, topicId } = withTopic(digesting());
    const first = await generateDigest(ctx, { topicId });
    const second = await generateDigest(ctx, { topicId });
    if (!first.ok || !second.ok) throw new Error("expected ok");

    const history = digestsOfTopic(state().digests, topicId);
    expect(history).toHaveLength(2);
    expect(new Set(history.map((d) => d.id)).size).toBe(2);
    expect(history[1]!.sections).toHaveLength(1);
  });

  it("keeps only the most recent digests per period", async () => {
    const { ctx, state, topicId } = withTopic(digesting());
    for (let i = 0; i < DIGEST_HISTORY + 3; i += 1) {
      await generateDigest(ctx, { topicId });
    }
    expect(Object.keys(state().digests)).toHaveLength(DIGEST_HISTORY);
  });

  it("reports an unknown topic and a provider failure", async () => {
    const { ctx } = harness();
    expect(await generateDigest(ctx, { topicId: "ghost" as TopicId })).toEqual({
      ok: false,
      error: { kind: "domain", message: "Тема не найдена" },
    });

    const failing = withTopic(failingProvider());
    expect(await generateDigest(failing.ctx, { topicId: failing.topicId })).toEqual({
      ok: false,
      error: { kind: "network", message: "нет сети" },
    });
  });
});

describe("since in the future", () => {
  it("is refused, because there is no news there yet", async () => {
    const { ctx, topicId } = withTopic(digesting());
    expect(await generateDigest(ctx, { topicId, since: instantOf("2026-08-23T00:00:00Z") })).toEqual({
      ok: false,
      error: { kind: "domain", message: "Время «с» должно быть в прошлом" },
    });
  });
});

describe("generateFeed", () => {
  it("gathers every topic over one window and marks them as one feed", async () => {
    const provider = digesting();
    const { ctx, state, topicId } = withTopic(provider);
    const other = addTopic(ctx, { parentId: null, title: "Rust" });
    if (!other.ok) throw new Error("expected ok");

    const results = await generateFeed(ctx, instantOf("2026-08-20T00:00:00Z"));

    expect(results.every((r) => r.ok)).toBe(true);
    expect(provider.calls.map((c) => c.window.from)).toEqual(["2026-08-20T00:00:00.000Z", "2026-08-20T00:00:00.000Z"]);
    const [batch] = feedBatches(state().digests);
    expect(batch?.digests.map((d) => d.topicId).sort()).toEqual([topicId, other.value.id].sort());
  });

  it("starts the next feed where the last one ended", async () => {
    const provider = digesting();
    const { ctx } = withTopic(provider);
    await generateFeed(ctx);
    expect(provider.calls[0].window.from).toBe("2026-08-21T10:00:00.000Z");
    await generateFeed(ctx);
    expect(provider.calls[1].window.from).toBe("2026-08-22T10:00:00.000Z");
  });
});

describe("digestTaskKey", () => {
  it("is one per topic: a feed and the topic screen share it, so a topic is never gathered twice at once", () => {
    expect(digestTaskKey("t1" as TopicId)).toBe("digest:t1");
  });
});
