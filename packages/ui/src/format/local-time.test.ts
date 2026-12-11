import { describe, expect, it } from "vitest";
import { fromLocalInput, toLocalInput } from "./local-time.js";

describe("local time for a datetime-local field", () => {
  it("round-trips an instant to the minute in the device's zone", () => {
    const instant = "2026-12-11T09:30:00.000Z";
    expect(toLocalInput(instant)).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    expect(fromLocalInput(toLocalInput(instant))).toBe(instant);
  });

  it("names nothing for an empty or broken value", () => {
    expect(fromLocalInput("")).toBe("");
    expect(fromLocalInput("not a date")).toBe("");
    expect(toLocalInput("not a date")).toBe("");
  });
});
