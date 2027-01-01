import { instantOf } from "@pna/core";
import { describe, expect, it } from "vitest";
import { feedBrief, feedResultSchema, type FeedJobInput } from "./feed-job.js";

const input: FeedJobInput = {
  window: { from: instantOf("2026-12-31T00:00:00.000Z"), to: instantOf("2027-01-01T00:00:00.000Z") },
  language: "ru",
  news: [],
  learning: [],
  seenUrls: [],
};

describe("feed brief: notes, terms and the lead (NT-1)", () => {
  const { instructions, output_schema } = feedBrief(input);

  it("asks for a note only with a concrete reason, about one item in three, never filler", () => {
    expect(instructions).toMatch(/NOTES AND TERMS/);
    expect(instructions).toMatch(/one item in three/);
    expect(instructions).toMatch(/never filler/i);
    expect(instructions).toMatch(/140 characters/);
    expect(instructions).toMatch(/neutral/i);
  });

  it("asks for terms that occur verbatim in the text, at most three", () => {
    expect(instructions).toMatch(/at most 3 terms/);
    expect(instructions).toMatch(/verbatim/);
  });

  it("asks for the lead story", () => {
    expect(instructions).toMatch(/lead: the url of the single most important news item/);
  });

  it("puts note and terms on every item and lead on the result, none optional", () => {
    const schema = output_schema as {
      required: string[];
      properties: Record<string, { items: { required: string[] } }>;
    };
    expect(schema.required).toContain("lead");
    expect(schema.properties.news?.items.required).toEqual(expect.arrayContaining(["note", "terms"]));
    expect(schema.properties.learning?.items.required).toEqual(expect.arrayContaining(["note", "terms"]));
  });

  it("reads a result with them", () => {
    const parsed = feedResultSchema.safeParse({
      news: [
        {
          topic_id: "t",
          title: "T",
          url: "https://a.example/1",
          source_title: "S",
          published_at: "2027-01-01",
          gist: "G",
          article: [],
          note: "Вам: паромы могут задержаться",
          terms: [{ term: "G", explanation: "E" }],
        },
      ],
      learning: [],
      gaps: [],
      lead: "https://a.example/1",
    });
    expect(parsed.success).toBe(true);
  });
});
