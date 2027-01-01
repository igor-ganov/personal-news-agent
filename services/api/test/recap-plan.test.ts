import type { RecapResultPayload } from "@pna/agent";
import { instantOf, type FeedProfile, type FeedTopicProfile } from "@pna/core";
import { describe, expect, it } from "vitest";
import { checkRecap } from "../src/recaps/check.js";
import { nextRecap, recapTopics } from "../src/recaps/plan.js";

const NOW = instantOf("2027-01-01T10:00:00.000Z");

const topic = (id: string, language = "ru"): FeedTopicProfile => ({
  id,
  title: id.toUpperCase(),
  brief: "",
  focus: [],
  excludes: [],
  language,
  level: "intermediate",
});

const profile: FeedProfile = {
  version: 1,
  news: [topic("genoa", "it"), topic("ai")],
  learning: [topic("ai"), topic("psy")],
};

describe("recapTopics", () => {
  it("lists news roots, then learning roots not listed yet, each once with its angle", () => {
    expect(recapTopics(profile).map((one) => [one.topic.id, one.angle])).toEqual([
      ["genoa", "news"],
      ["ai", "both"],
      ["psy", "learning"],
    ]);
  });
});

describe("nextRecap", () => {
  it("plans the first topic without a recap of the past year, in its own language", () => {
    expect(nextRecap(profile, { done: new Set(), failed: new Set() }, NOW)).toEqual({
      year: 2026,
      language: "it",
      angle: "news",
      topic: topic("genoa", "it"),
    });
  });

  it("skips topics already written and topics whose job failed lately", () => {
    const next = nextRecap(profile, { done: new Set(["genoa"]), failed: new Set(["ai"]) }, NOW);
    expect(next?.topic.id).toBe("psy");
    expect(next?.angle).toBe("learning");
  });

  it("plans nothing once every topic has its recap", () => {
    expect(nextRecap(profile, { done: new Set(["genoa", "ai", "psy"]), failed: new Set() }, NOW)).toBeUndefined();
  });
});

const block = (kind: "paragraph" | "heading", text: string) => ({ kind, text, items: [], by: "", value: "" });
const source = (n: number, published_at = "2026-06-01") => ({ title: `S${n}`, url: `https://s${n}.example/a`, published_at });

const good = (): RecapResultPayload => ({
  topic_id: "genoa",
  year: 2026,
  title: "Генуя: год",
  gist: "Главное",
  article: Array.from({ length: 8 }, (_, i) => block(i % 3 === 1 ? "heading" : "paragraph", `Часть ${i}`)),
  timeline: [{ month: 3, text: "Весна" }],
  sources: [1, 2, 3, 4, 5].map((n) => source(n)),
});

const input = { year: 2026, language: "ru", angle: "news" as const, topic: topic("genoa") };

describe("checkRecap", () => {
  it("accepts a long enough recap with five sources from the year", () => {
    expect(checkRecap(input, good())).toEqual([]);
  });

  it("accepts a review of the year published in the first quarter after it", () => {
    expect(checkRecap(input, { ...good(), sources: [...good().sources.slice(1), source(9, "2027-03-20")] })).toEqual([]);
  });

  it("lists every problem at once", () => {
    const problems = checkRecap(input, {
      ...good(),
      topic_id: "ai",
      year: 2025,
      title: " ",
      article: [block("paragraph", "один"), block("paragraph", " ")],
      timeline: [{ month: 13, text: "x" }, { month: 2, text: "" }],
      sources: [
        source(1),
        source(1),
        { title: "http", url: "http://plain.example/a", published_at: "2026-02-01" },
        source(4, "2025-12-31"),
        source(5, "someday"),
      ],
    });
    expect(problems).toEqual([
      expect.stringContaining('topic_id "ai"'),
      expect.stringContaining("year 2025"),
      expect.stringContaining("title and gist"),
      expect.stringContaining("at least 8 blocks (has 1)"),
      expect.stringContaining("at least 5 distinct https sources (has 3)"),
      expect.stringContaining("http://plain.example/a: every source must be https"),
      expect.stringContaining("s1.example/a: appears more than once"),
      expect.stringContaining("https://s4.example/a: published 2025-12-31"),
      expect.stringContaining("https://s5.example/a: no date"),
      expect.stringContaining("timeline month 13"),
      expect.stringContaining("timeline month 2: empty"),
    ]);
  });
});
