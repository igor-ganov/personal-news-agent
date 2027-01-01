import { afterEach, describe, expect, it } from "vitest";
import { capture, mount, query, queryAll, unmountAll } from "../testing/dom.js";
import { PnaTabs } from "./pna-tabs.js";

afterEach(unmountAll);

const TABS = [
  { id: "news", label: "Новости" },
  { id: "skills", label: "Учёба", badge: "2" },
  { id: "about", label: "О теме" },
];

const render = (active: string) => mount(Object.assign(new PnaTabs(), { tabs: TABS, active }));

describe("pna-tabs — one ink underline that slides to the current tab", () => {
  it("is a tablist whose current tab is selected", async () => {
    const tabs = await render("skills");
    expect(queryAll(tabs, "[role=tablist] [role=tab]").map((tab) => tab.getAttribute("aria-selected"))).toEqual([
      "false",
      "true",
      "false",
    ]);
  });

  it("draws one straight indicator, placed under the current tab, never a pencil stroke", async () => {
    const tabs = await render("skills");
    const indicators = queryAll<HTMLElement>(tabs, ".indicator");
    expect(indicators).toHaveLength(1);
    expect(indicators[0]?.getAttribute("aria-hidden")).toBe("true");
    expect(indicators[0]?.dataset["tab"]).toBe("skills");
    expect(query(tabs, "svg")).toBeNull();
  });

  it("moves the indicator with the current tab", async () => {
    const tabs = await render("news");
    tabs.active = "about";
    await tabs.updateComplete;
    expect(query<HTMLElement>(tabs, ".indicator")?.dataset["tab"]).toBe("about");
  });

  it("hides the indicator when no tab is current", async () => {
    const tabs = await render("");
    expect(query<HTMLElement>(tabs, ".indicator")?.dataset["tab"]).toBeUndefined();
  });

  it("asks for the tab that was pressed", async () => {
    const tabs = await render("news");
    const asked = capture<string>(tabs, "tab-select");
    const [, , about] = queryAll<HTMLButtonElement>(tabs, "[role=tab]");
    about?.click();
    await tabs.updateComplete;
    expect(asked).toEqual(["about"]);
  });
});
