import { describe, expect, it } from "vitest";
import { instantOf } from "../time/instant.js";
import { recapYear } from "./recap.js";

describe("recapYear", () => {
  it("is the calendar year before the current one, all year long", () => {
    expect(recapYear(instantOf("2027-01-01T00:30:00.000Z"))).toBe(2026);
    expect(recapYear(instantOf("2027-12-31T23:59:00.000Z"))).toBe(2026);
  });
});
