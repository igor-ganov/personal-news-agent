import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Rules of the look that no single component test would catch: they hold for
 * every screen at once, so they are checked over the sources themselves.
 */
const ROOTS = ["packages/ui/src", "apps/mobile/src"];

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? sources(join(dir, entry.name))
      : entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts")
        ? [join(dir, entry.name)]
        : [],
  );

const offenders = (pattern: RegExp): string[] =>
  ROOTS.flatMap(sources).flatMap((file) =>
    readFileSync(file, "utf8")
      .split("\n")
      .flatMap((line, i) => (pattern.test(line) ? [`${file}:${i + 1}: ${line.trim()}`] : [])),
  );

describe("the look across every screen", () => {
  // Arrows, crosses, ticks, gears and emoji render in the system font, not in
  // the drawn hand of the app; icons are drawn SVG instead.
  it("uses drawn icons, never Unicode symbols", () => {
    expect(offenders(/[←-⇿⌀-⏿■-➿⬀-⯿×›‹]|\p{Extended_Pictographic}/u)).toEqual([]);
  });

  // Letter-spaced capitals are the stock "eyebrow" of generated interfaces.
  it("never sets labels in spaced capitals", () => {
    expect(offenders(/text-transform:\s*uppercase/)).toEqual([]);
  });

  // Type is sized in rem, so the system text size scales every screen (VD-1);
  // only the pencil's tiny printed label is drawn to the pencil's own scale.
  it("sizes type in rem, never in pixels", () => {
    expect(offenders(/font-size:\s*[\d.]+px/).filter((line) => !line.includes("ui-pencil-button.ts"))).toEqual([]);
  });

  // The handwriting is the coworker's voice in the feed's margin notes (VD-1);
  // a label or a figure elsewhere in it reads as decoration.
  it("keeps the handwriting for the feed's notes and the pencil", () => {
    const allowed = /\/digests\/|ui-pencil-button\.ts|ui-poster\.ts|styles\/tokens\.ts/;
    expect(offenders(/--pna-hand/).filter((line) => !allowed.test(line))).toEqual([]);
  });
});
