import { afterEach, describe, expect, it } from "vitest";
import { capture, mount, query, unmountAll } from "../testing/dom.js";
import { PnaTermSheet } from "./pna-term-sheet.js";

afterEach(unmountAll);

const term = { term: "веерные отключения", explanation: "Свет отключают по очереди." };

describe("pna-term-sheet (NT-5)", () => {
  it("is a dialog named by the term and described by its explanation", async () => {
    const sheet = new PnaTermSheet();
    sheet.term = term;
    await mount(sheet);
    const dialog = query<HTMLDialogElement>(sheet, "dialog");
    expect(dialog?.getAttribute("aria-labelledby")).toBe("term");
    expect(query(sheet, "#term")?.textContent).toBe(term.term);
    expect(query(sheet, "#explanation")?.textContent).toBe(term.explanation);
    expect(dialog?.open).toBe(true);
  });

  it("asks to close on «Понятно» and on Escape, leaving the closing to the screen", async () => {
    const sheet = new PnaTermSheet();
    sheet.term = term;
    await mount(sheet);
    const closes = capture(sheet, "term-close");
    (query(sheet, "ui-button") as HTMLElement).click();
    query(sheet, "dialog")?.dispatchEvent(new Event("cancel", { cancelable: true }));
    expect(closes).toHaveLength(2);
  });

  it("closes when the term is cleared", async () => {
    const sheet = new PnaTermSheet();
    sheet.term = term;
    await mount(sheet);
    sheet.term = undefined;
    await sheet.updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(query<HTMLDialogElement>(sheet, "dialog")?.open).toBe(false);
  });
});
