import { afterEach, describe, expect, it } from "vitest";
import { toLocalInput } from "../format/local-time.js";
import { capture, click, mount, query, text, unmountAll } from "../testing/dom.js";
import { PnaSince } from "./pna-since.js";

const AUTO = "2026-12-10T08:30:00.000Z";
const PICKED = "2026-12-01T00:00:00.000Z";

const render = async () => {
  const element = new PnaSince();
  element.since = AUTO;
  return mount(element);
};

const field = (element: PnaSince) => query<HTMLElement & { value: string }>(element, "ui-field");

const type = async (element: PnaSince, value: string): Promise<void> => {
  field(element)?.dispatchEvent(new CustomEvent("field-input", { detail: value, bubbles: true, composed: true }));
  await element.updateComplete;
};

afterEach(unmountAll);

describe("pna-since", () => {
  it("fills in the moment of the last gathering by itself", async () => {
    const element = await render();
    expect(field(element)?.value).toBe(toLocalInput(AUTO));
    expect(text(element)).toContain("С последнего сбора");
  });

  it("gathers from the automatic moment when nothing was changed", async () => {
    const element = await render();
    const asked = capture<string>(element, "since-request");
    await click(element, query(element, ".go"));
    expect(asked).toEqual([AUTO]);
  });

  it("gathers from a moment set by hand, once, then goes back to the automatic one", async () => {
    const element = await render();
    const asked = capture<string>(element, "since-request");
    await type(element, toLocalInput(PICKED));
    expect(text(element)).toContain("Задано вручную");

    await click(element, query(element, ".go"));
    expect(asked).toEqual([PICKED]);
    expect(field(element)?.value).toBe(toLocalInput(AUTO));
  });

  it("drops a hand-set moment on «Вернуть авто»", async () => {
    const element = await render();
    await type(element, toLocalInput(PICKED));
    await click(element, query(element, ".auto ui-button"));
    expect(field(element)?.value).toBe(toLocalInput(AUTO));
    expect(text(element)).not.toContain("Задано вручную");
  });
});
