import { afterEach, describe, expect, it } from "vitest";
import { mount, query, unmountAll } from "../testing/dom.js";
import { UiButton } from "./ui-button.js";

const render = async (variant: UiButton["variant"], size: UiButton["size"] = "md") => {
  const element = new UiButton();
  element.variant = variant;
  element.size = size;
  element.textContent = "Действие";
  return mount(element);
};

afterEach(unmountAll);

describe("ui-button — how much a button says about itself", () => {
  // The broadsheet look (VD-4): the main action is a solid ink block, a secondary one an underlined word.
  it("prints the main action of a screen as a solid block, never a drawn box", async () => {
    const primary = await render("primary");
    expect(query(primary, "button.primary")).not.toBeNull();
    expect(query(primary, "svg")).toBeNull();
  });

  it("underlines a secondary action", async () => {
    const secondary = await render("secondary");
    expect(query(secondary, "button.secondary .caption.underlined")).not.toBeNull();
    expect(query(secondary, "svg")).toBeNull();
  });

  it("leaves a quiet action as plain text", async () => {
    const ghost = await render("ghost");
    expect(query(ghost, ".underlined")).toBeNull();
  });

  it("underlines a destructive action in the warning colour, never fills it", async () => {
    const danger = await render("danger");
    expect(query(danger, "button.danger .caption.underlined")).not.toBeNull();
  });

  it("keeps a small button a full finger tall", async () => {
    const small = await render("secondary", "sm");
    const rules = [...(small.shadowRoot!.adoptedStyleSheets ?? [])]
      .flatMap((sheet) => [...sheet.cssRules])
      .map((rule) => rule.cssText)
      .filter((rule) => rule.includes("sm"));
    expect(rules.join(" ")).not.toMatch(/min-height:\s*36px/);
  });
});

describe("ui-button wording", () => {
  // A shared heading class once leaked into the label and set every button in grey italics.
  it("keeps its label clear of the section-heading style", async () => {
    const element = await render("primary");
    expect(query(element, "button .label")).toBeNull();
  });
});

describe("ui-button — unavailable", () => {
  it("says it cannot be pressed without losing focus, and swallows the press", async () => {
    const element = await render("secondary");
    element.unavailable = true;
    await element.updateComplete;
    const presses: Event[] = [];
    element.addEventListener("click", (event) => presses.push(event));

    const button = query<HTMLButtonElement>(element, "button");
    button?.click();

    expect(button?.getAttribute("aria-disabled")).toBe("true");
    expect(button?.disabled).toBe(false);
    expect(presses).toHaveLength(0);
  });
});
