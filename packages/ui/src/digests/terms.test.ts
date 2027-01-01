import { describe, expect, it } from "vitest";
import { markTerms } from "./terms.js";

const terms = [
  { term: "rolling blackouts", explanation: "By turns." },
  { term: "grid", explanation: "The network." },
];

describe("markTerms (NT-5)", () => {
  it("marks the first occurrence of each term, whatever its case and spacing, keeping the text's own words", () => {
    const { parts, taken } = markTerms("The Rolling  blackouts hit the grid; the grid held.", terms, new Set());
    expect(parts).toEqual([
      { kind: "text", text: "The " },
      { kind: "term", index: 0, text: "Rolling  blackouts" },
      { kind: "text", text: " hit the " },
      { kind: "term", index: 1, text: "grid" },
      { kind: "text", text: "; the grid held." },
    ]);
    expect([...taken]).toEqual([0, 1]);
  });

  it("leaves a term already marked earlier in the article as plain text", () => {
    const { parts } = markTerms("The grid again.", terms, new Set([1]));
    expect(parts).toEqual([{ kind: "text", text: "The grid again." }]);
  });

  it("treats a term's special characters literally", () => {
    const { parts } = markTerms("A (b) c", [{ term: "(b)", explanation: "x" }], new Set());
    expect(parts.map((p) => p.kind)).toEqual(["text", "term", "text"]);
  });

  it("marks a term only as whole words, never inside another word", () => {
    const { parts } = markTerms("Обрыв линии, потом ИИ.", [{ term: "ИИ", explanation: "x" }], new Set());
    expect(parts).toEqual([
      { kind: "text", text: "Обрыв линии, потом " },
      { kind: "term", index: 0, text: "ИИ" },
      { kind: "text", text: "." },
    ]);
  });

  it("returns the text whole when there are no terms", () => {
    expect(markTerms("Plain.", [], new Set()).parts).toEqual([{ kind: "text", text: "Plain." }]);
  });
});
