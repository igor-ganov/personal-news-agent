import { describe, expect, it } from "vitest";
import { digestSystem, digestPrompt } from "../prompts/digest.js";
import { digestSchema, toDigestDraft } from "../schemas/digest.js";
import { toolInputSchema } from "../schemas/json-schema.js";
import { T0, testContext } from "../testing/fixtures.js";
import type { AgentJobRequest } from "../jobs/contract.js";
import { acceptResult, briefOf } from "./job-calls.js";

const digest: AgentJobRequest = {
  kind: "digest",
  input: {
    context: testContext(),
    period: "day",
    window: { from: T0, to: T0 },
    sources: [],
    blockedHosts: ["spam.example"],
    now: T0,
  },
};

const payload = {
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
          published_at: "2026-08-22",
          summary: "Gist",
          relevance: "Why it matters",
          tags: ["x"],
          article: [{ kind: "paragraph", text: "Body", items: [], by: "", value: "" }],
        },
      ],
    },
  ],
};

describe("briefOf", () => {
  it("hands the coworker the same prompt and schema the API call uses", () => {
    if (digest.kind !== "digest") throw new Error("fixture");
    const brief = briefOf(digest);
    expect(brief.instructions).toContain(digestSystem("day"));
    expect(brief.instructions).toContain(digestPrompt(digest.input));
    expect(brief.output_schema).toEqual(toolInputSchema(digestSchema));
    expect(brief.searches).toBe(8);
    expect(brief.blocked_hosts).toEqual(["spam.example"]);
  });
});

describe("acceptResult", () => {
  it("maps a valid answer to the same draft the API path returns", () => {
    const result = acceptResult(digest, payload);
    expect(result).toEqual({ ok: true, value: toDigestDraft(digestSchema.parse(payload)) });
  });

  it("refuses an answer off the schema and says where", () => {
    const result = acceptResult(digest, { headline: "h", sections: [{ title: 1 }] });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.kind).toBe("invalid-output");
    expect(result.error.message).toContain("summary");
    expect(result.error.message).toContain("sections.0.title");
  });
});
