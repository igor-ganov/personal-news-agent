import { feedProfile, focusId, instantOf, type Topic, type TopicId } from "@pna/core";
import { describe, expect, it } from "vitest";
import { feedProfileSchema } from "./feed-job.js";

const T0 = instantOf("2026-10-01T00:00:00Z");

const topic = (id: string, over: Partial<Topic> = {}): Topic => ({
  id: id as TopicId,
  parentId: null,
  title: id,
  brief: `${id} brief`,
  focusAreas: [],
  excludes: [],
  language: "ru",
  level: "intermediate",
  createdAt: T0,
  updatedAt: T0,
  ...over,
});

const area = (title: string) => ({ id: focusId(title), title, detail: "x".repeat(600), weight: 3 });

describe("feed profile contract", () => {
  it("a profile built from a large topic tree is accepted by the server", () => {
    const root = topic("root", { brief: "b".repeat(3000), excludes: Array.from({ length: 70 }, (_, i) => `ex ${i}`) });
    const children = Array.from({ length: 60 }, (_, i) =>
      topic(`child-${i}`, { parentId: root.id, focusAreas: [area(`a${i}`), area(`b${i}`)] }),
    );
    const profile = feedProfile(Object.fromEntries([root, ...children].map((t) => [t.id, t])));
    const parsed = feedProfileSchema.safeParse(profile);
    expect(parsed.success ? [] : parsed.error.issues.map((issue) => issue.path.join("."))).toEqual([]);
  });
});

describe("feed profile from an older app", () => {
  it("cuts an oversized profile to the limits instead of refusing it", () => {
    const big = {
      id: "t",
      title: "t",
      brief: "b".repeat(5000),
      focus: Array.from({ length: 150 }, (_, i) => `${i} ${"f".repeat(700)}`),
      excludes: Array.from({ length: 80 }, (_, i) => `ex ${i}`),
      language: "ru",
      level: "advanced",
    };
    const parsed = feedProfileSchema.safeParse({ version: 1, news: [big], learning: [] });
    expect(parsed.success).toBe(true);
    const topic = parsed.success ? parsed.data.news[0] : undefined;
    expect([topic?.brief.length, topic?.focus.length, topic?.focus[0]?.length, topic?.excludes.length]).toEqual([
      2000, 80, 500, 50,
    ]);
  });
});
