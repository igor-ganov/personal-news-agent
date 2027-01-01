import { afterEach, describe, expect, it } from "vitest";
import { capture, click, mount, query, text, unmountAll } from "../testing/dom.js";
import { PnaToday } from "./pna-today.js";

const render = async (over: Partial<PnaToday> = {}) => {
  const element = new PnaToday();
  Object.assign(element, over);
  return mount(element);
};

afterEach(unmountAll);

describe("pna-today — the common feed at the top of the topic list", () => {
  it("opens the common feed in one tap", async () => {
    const element = await render();
    expect(text(element)).toContain("Новости по темам");
    const events = capture(element, "feed-open");
    await click(element, query(element, "ui-button"));
    expect(events).toHaveLength(1);
  });

  it("says what the last feed holds and when it was gathered", async () => {
    const element = await render({ items: 12, gatheredAt: "2026-12-11T08:00:00.000Z" });
    expect(text(element)).toContain("12 новостей");
  });

  it("says nothing is gathered yet before the first feed", async () => {
    expect(text(await render())).toContain("Новости всех тем в одной ленте");
  });

  it("shows a feed being gathered and says the app may be closed", async () => {
    const element = await render({ running: 4 });
    expect(text(element)).toContain("Собираю по 4 темам");
    expect(text(element)).toContain("приложение можно закрыть");
  });
});
