import type { FeedTopicProfile } from "@pna/core";
import { describe, expect, it } from "vitest";
import { recapBrief, recapResultSchema, type RecapJobInput } from "./recap-job.js";

const topic: FeedTopicProfile = {
  id: "genoa",
  title: "Генуя",
  brief: "Город, порт, местная политика",
  focus: ["Порт", "Мэрия"],
  excludes: ["Футбол"],
  language: "ru",
  level: "intermediate",
};

const input = (angle: RecapJobInput["angle"]): RecapJobInput => ({ year: 2026, language: "ru", angle, topic });

describe("recapBrief", () => {
  it("names the topic, the year and the language, and the fields the topic profile holds", () => {
    const { instructions } = recapBrief(input("news"));
    expect(instructions).toContain("TOPIC: id: genoa · Генуя (level intermediate)");
    expect(instructions).toContain("YEAR: 2026");
    expect(instructions).toContain("OUTPUT LANGUAGE: ru");
    expect(instructions).toContain("focus: Порт; Мэрия");
    expect(instructions).toContain("NOT interested in: Футбол");
    expect(instructions).toContain("submit_result");
  });

  it("asks a news topic for the year month by month, several sides and local press", () => {
    const { instructions } = recapBrief(input("news"));
    expect(instructions).toMatch(/month by month/);
    expect(instructions).toMatch(/more than one side/);
    expect(instructions).toContain("Il Secolo XIX");
    expect(instructions).not.toMatch(/what to study next/);
  });

  it("asks a learning topic what changed in the field and what to study next", () => {
    const { instructions } = recapBrief(input("learning"));
    expect(instructions).toMatch(/what changed in the field/);
    expect(instructions).toMatch(/what to study next/);
    expect(instructions).not.toContain("Il Secolo XIX");
  });

  it("asks a topic that is both for both angles", () => {
    const { instructions } = recapBrief(input("both"));
    expect(instructions).toMatch(/month by month/);
    expect(instructions).toMatch(/what to study next/);
  });

  it("hands over a JSON Schema that requires every field of the result", () => {
    const { output_schema, searches } = recapBrief(input("news"));
    expect(output_schema).toMatchObject({
      type: "object",
      required: expect.arrayContaining(["topic_id", "year", "title", "gist", "article", "timeline", "sources"]),
    });
    expect(searches).toBeGreaterThanOrEqual(8);
  });
});

describe("recapResultSchema", () => {
  it("reads a result with article blocks, a timeline and dated sources", () => {
    const parsed = recapResultSchema.safeParse({
      topic_id: "genoa",
      year: 2026,
      title: "Генуя в 2026 году",
      gist: "Главное за год",
      article: [{ kind: "paragraph", text: "Текст", items: [], by: "", value: "" }],
      timeline: [{ month: 1, text: "Январь" }],
      sources: [{ title: "Il Secolo XIX", url: "https://www.ilsecoloxix.it/a", published_at: "2026-03-01" }],
    });
    expect(parsed.success).toBe(true);
  });

  it("refuses a field it does not know", () => {
    expect(recapResultSchema.safeParse({ topic_id: "genoa", extra: 1 }).success).toBe(false);
  });
});
