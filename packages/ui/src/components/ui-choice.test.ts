import { afterEach, describe, expect, it } from "vitest";
import { capture, mount, query, queryAll, unmountAll } from "../testing/dom.js";
import { UiChoice } from "./ui-choice.js";

afterEach(unmountAll);

const render = async (value: string) =>
  mount(
    Object.assign(new UiChoice(), {
      legend: "В ленте",
      name: "feed",
      value,
      options: [
        { value: "both", label: "Новости и учёба" },
        { value: "off", label: "Не показывать" },
      ],
    }),
  );

describe("ui-choice — one of several, drawn by hand", () => {
  it("is a group of real radios under one legend", async () => {
    const element = await render("off");
    expect(query(element, "fieldset legend")?.textContent?.trim()).toBe("В ленте");
    const radios = queryAll<HTMLInputElement>(element, "input[type=radio]");
    expect(radios.map((radio) => [radio.name, radio.value, radio.checked])).toEqual([
      ["feed", "both", false],
      ["feed", "off", true],
    ]);
    expect(queryAll(element, "label").map((label) => label.textContent?.trim())).toEqual(["Новости и учёба", "Не показывать"]);
  });

  it("marks the chosen one with a drawn dot", async () => {
    const element = await render("both");
    expect(queryAll(element, "label .dot .mark")).toHaveLength(1);
  });

  it("announces the new choice", async () => {
    const element = await render("both");
    const chosen = capture<string>(element, "choice-change");
    queryAll<HTMLInputElement>(element, "input")[1]?.click();
    await element.updateComplete;
    expect(chosen).toEqual(["off"]);
  });
});
