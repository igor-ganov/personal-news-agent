import { describe, expect, it } from "vitest";
import type { Digest, DigestItem } from "../model/digest.js";
import type { DigestId, TopicId } from "../model/ids.js";
import { makeDigest } from "../testing/builders.js";
import { instantOf } from "../time/instant.js";
import { compileFeed, feedBatches, feedSince, latestNews, periodOf, topicSince } from "./since.js";

const NOW = instantOf("2026-12-11T12:00:00Z");
const t1 = "t1" as TopicId;
const t2 = "t2" as TopicId;

const item = (url: string, publishedAt: string | null = null): DigestItem => ({
  title: url,
  url,
  sourceTitle: "s",
  publishedAt: publishedAt === null ? null : instantOf(publishedAt),
  summary: "",
  relevance: "",
  tags: [],
});

const digest = (id: string, over: Partial<Digest>): Digest =>
  makeDigest({ id: id as DigestId, topicId: t1, ...over });

const map = (...digests: Digest[]) => Object.fromEntries(digests.map((d) => [d.id, d]));

describe("periodOf", () => {
  it("names a window by its length, so the prompt can scale its effort", () => {
    const from = (iso: string) => ({ from: instantOf(iso), to: NOW });
    expect(periodOf(from("2026-12-10T20:00:00Z"))).toBe("day");
    expect(periodOf(from("2026-12-05T12:00:00Z"))).toBe("week");
    expect(periodOf(from("2026-11-20T12:00:00Z"))).toBe("month");
    expect(periodOf(from("2026-06-01T12:00:00Z"))).toBe("year");
  });
});

describe("topicSince", () => {
  it("starts where the topic's last digest ended", () => {
    const digests = map(
      digest("old", { window: { from: instantOf("2026-12-01T00:00:00Z"), to: instantOf("2026-12-02T00:00:00Z") }, generatedAt: instantOf("2026-12-02T00:00:00Z") }),
      digest("new", { window: { from: instantOf("2026-12-02T00:00:00Z"), to: instantOf("2026-12-10T08:30:00Z") }, generatedAt: instantOf("2026-12-10T08:31:00Z") }),
      digest("other", { topicId: t2, window: { from: NOW, to: NOW }, generatedAt: NOW }),
    );
    expect(topicSince(digests, t1, NOW)).toBe("2026-12-10T08:30:00.000Z");
  });

  it("looks back one day for a topic never gathered", () => {
    expect(topicSince({}, t1, NOW)).toBe("2026-12-10T12:00:00.000Z");
  });
});

const batchWindow = { from: instantOf("2026-12-10T12:00:00Z"), to: instantOf("2026-12-11T10:00:00Z") };

describe("feedBatches and feedSince", () => {
  it("groups the digests one feed request gathered, newest request first", () => {
    const digests = map(
      digest("a1", { batch: "b1", window: { from: NOW, to: NOW } }),
      digest("a2", { batch: "b2", topicId: t2, window: batchWindow }),
      digest("a3", { batch: "b2", window: batchWindow }),
      digest("solo", {}),
    );
    const batches = feedBatches(digests);
    expect(batches.map((b) => b.id)).toEqual(["b1", "b2"]);
    expect(batches[1]!.digests.map((d) => d.id).sort()).toEqual(["a2", "a3"]);
  });

  it("starts the next feed where the last one ended, and a day back before the first", () => {
    expect(feedSince(map(digest("a", { batch: "b", window: batchWindow })), NOW)).toBe("2026-12-11T10:00:00.000Z");
    expect(feedSince(map(digest("solo", { window: batchWindow })), NOW)).toBe("2026-12-10T12:00:00.000Z");
  });
});

describe("compileFeed", () => {
  const titles = { [t1]: "Rust", [t2]: "Go" };

  it("merges every topic's items, newest news first, each with its topic and its article address", () => {
    const entries = compileFeed(
      [
        digest("d1", { sections: [{ title: "s", items: [item("https://a/1", "2026-12-10T09:00:00Z"), item("https://a/2", "2026-12-11T09:00:00Z")] }] }),
        digest("d2", { topicId: t2, sections: [{ title: "s", items: [item("https://b/1", "2026-12-10T20:00:00Z")] }] }),
      ],
      titles,
    );
    expect(entries.map((e) => [e.item.url, e.topicTitle, e.digestId, e.index])).toEqual([
      ["https://a/2", "Rust", "d1", 1],
      ["https://b/1", "Go", "d2", 0],
      ["https://a/1", "Rust", "d1", 0],
    ]);
  });

  it("shows a story two topics both found once, and undated items last", () => {
    const entries = compileFeed(
      [
        digest("d1", { sections: [{ title: "s", items: [item("https://x/same?utm_source=a"), item("https://a/1", "2026-12-10T09:00:00Z")] }] }),
        digest("d2", { topicId: t2, sections: [{ title: "s", items: [item("https://x/same/")] }] }),
      ],
      titles,
    );
    expect(entries.map((e) => e.item.url)).toEqual(["https://a/1", "https://x/same?utm_source=a"]);
  });
});

describe("latestNews", () => {
  it("says how many items the topic's newest digest holds and when it was gathered", () => {
    const digests = map(
      digest("d1", { generatedAt: instantOf("2026-12-10T08:00:00Z"), sections: [{ title: "s", items: [item("https://a/1")] }] }),
      digest("d2", { generatedAt: instantOf("2026-12-11T08:00:00Z"), sections: [{ title: "s", items: [item("https://a/1"), item("https://a/2")] }] }),
    );
    expect(latestNews(digests, t1)).toEqual({ kind: "ready", items: 2, at: "2026-12-11T08:00:00.000Z" });
    expect(latestNews(digests, t2)).toEqual({ kind: "missing" });
  });
});
