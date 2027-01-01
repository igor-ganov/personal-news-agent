import { instantOf, type RecapEntry } from "@pna/core";
import { afterEach, describe, expect, it } from "vitest";
import { mount, query, queryAll, text, unmountAll } from "../testing/dom.js";
import type { UiNotice } from "../components/ui-notice.js";
import { PnaRecapList } from "./pna-recap-list.js";

const AT = instantOf("2027-01-01T12:00:00.000Z");
const ready: RecapEntry = {
  topicId: "genoa",
  topicTitle: "Генуя",
  year: 2026,
  status: "ready",
  id: "r1",
  title: "Генуя: год порта",
  gist: "Главное за год",
  writtenAt: AT,
};
const writing: RecapEntry = { topicId: "ai", topicTitle: "ИИ", year: 2026, status: "writing" };
const queued: RecapEntry = { topicId: "psy", topicTitle: "Психология", year: 2026, status: "queued" };
const failed: RecapEntry = { topicId: "ua", topicTitle: "Украина", year: 2026, status: "failed" };

const render = (over: Partial<PnaRecapList> = {}) =>
  mount(Object.assign(new PnaRecapList(), { year: 2026, entries: [writing, queued, ready], ...over }));

afterEach(unmountAll);

describe("pna-recap-list", () => {
  it("links a ready recap by its title to its own address, with topic and gist as its description", async () => {
    const list = await render();
    const links = queryAll<HTMLAnchorElement>(list, "a.recap");
    expect(links).toHaveLength(1);
    expect(links[0]?.getAttribute("href")).toBe("#/recaps/genoa/2026");
    const name = list.shadowRoot?.getElementById(links[0]?.getAttribute("aria-labelledby") ?? "");
    expect(name?.textContent?.trim()).toBe("Генуя: год порта");
    expect(links[0]?.getAttribute("aria-describedby")?.split(" ")).toHaveLength(2);
  });

  it("shows a topic not ready yet in one calm line: being written now, in the queue, or tried again tomorrow", async () => {
    const list = await render({ entries: [writing, queued, failed] });
    const pending = queryAll(list, "li.pending").map((li) => li.textContent?.replace(/\s+/g, " ").trim());
    expect(pending).toEqual(["ИИ Пишется сейчас…", "Украина Не вышло — попробуем снова завтра", "Психология В очереди"]);
  });

  it("lists written recaps first and names every topic as a heading, for jumping between them", async () => {
    const list = await render();
    expect(queryAll(list, "h2").map((h) => h.textContent?.trim())).toEqual(["Генуя", "ИИ", "Психология"]);
  });

  it("says once, not on every row, that the coworker comes hourly, and only while a recap waits for it", async () => {
    expect(query(await render(), ".note")?.textContent?.trim()).toBe("Ждёт коворкера — он заходит раз в час");
    unmountAll();
    expect(query(await render({ entries: [ready, writing] }), ".note")).toBeNull();
  });

  it("says how many are ready, politely", async () => {
    const list = await render();
    expect(query(list, "[role=status]")?.textContent?.trim()).toBe("Готово 1 из 3");
  });

  it("explains an empty list and shows loading and errors", async () => {
    const notice = async (over: Partial<PnaRecapList>) => query<UiNotice>(await render(over), "ui-notice")?.message ?? "";
    expect(await notice({ entries: [] })).toMatch(/Итоги пишутся по темам/);
    expect(await notice({ entries: [], loading: true })).toMatch(/Загружаем итоги/);
    expect(await notice({ entries: [], error: "Нет сети" })).toBe("Нет сети");
    expect(text(await render({ entries: [] }))).toMatch(/Что произошло за год в ваших темах/);
  });
});
