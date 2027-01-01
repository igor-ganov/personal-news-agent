import { afterEach, describe, expect, it } from "vitest";
import { mount, query, unmountAll } from "../testing/dom.js";
import { UiCard } from "./ui-card.js";
import { UiNotice } from "./ui-notice.js";

afterEach(unmountAll);

describe("ui-card — a block of the page set off by rules, not a box", () => {
  it("names its block with a heading and never draws a frame round it", async () => {
    const card = await mount(Object.assign(new UiCard(), { heading: "Источники", subtitle: "12 сайтов" }));
    expect(query(card, "section h2")?.textContent).toBe("Источники");
    expect(query(card, ".subtitle")?.textContent).toBe("12 сайтов");
    expect(query(card, "svg")).toBeNull();
  });
});

describe("ui-notice — a message set off by a rule", () => {
  it("marks an error with a rule in the warning colour and an alert role, never a drawn frame", async () => {
    const notice = await mount(Object.assign(new UiNotice(), { tone: "error", message: "Нет сети" }));
    expect(query(notice, ".notice.error[role=alert]")?.textContent).toContain("Нет сети");
    expect(query(notice, "svg")).toBeNull();
  });

  it("keeps a hint a quiet status", async () => {
    const notice = await mount(Object.assign(new UiNotice(), { tone: "info", message: "Пока пусто" }));
    expect(query(notice, ".notice.info[role=status]")).not.toBeNull();
  });
});
