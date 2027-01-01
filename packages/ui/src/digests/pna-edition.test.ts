import { instantOf, type FeedItem } from "@pna/core";
import { afterEach, describe, expect, it } from "vitest";
import { capture, click, mount, query, queryAll, unmountAll } from "../testing/dom.js";
import { PnaEdition, progressText } from "./pna-edition.js";

const RUN = "2027-01-01T05:45:00.000Z";
const words = (n: number): string => Array.from({ length: n }, () => "w").join(" ");

const item = (id: string, topic: string, over: Partial<FeedItem> = {}): FeedItem => ({
  id,
  kind: "news",
  topicId: topic,
  topicTitle: topic,
  title: `Title ${id}`,
  url: `https://x.example/${id}`,
  sourceTitle: "Source",
  gist: `Gist ${id}`,
  article: [{ kind: "paragraph", text: words(400) }],
  concepts: [],
  buildsOn: [],
  sources: [],
  addedAt: instantOf(RUN),
  ...over,
});

const PAGE = [
  item("w1", "Война в Украине", { lead: true, note: "Matters to you" }),
  item("w2", "Война в Украине"),
  item("e1", "Экономика"),
  item("r1", "Россия"),
  item("l1", "Психология", { kind: "learning", concepts: ["bias"], buildsOn: ["memory"] }),
  item("y1", "Экономика", { addedAt: instantOf("2026-12-31T05:45:00.000Z") }),
];

const render = async (over: Partial<PnaEdition> = {}) =>
  mount(
    Object.assign(new PnaEdition(), {
      items: PAGE,
      status: { nextRunAt: instantOf("2027-01-01T17:45:00.000Z"), pending: "none", lastRunAt: instantOf(RUN), edition: 48 },
      now: "2027-01-01T08:00:00.000Z",
      ...over,
    }),
  );

afterEach(unmountAll);

describe("pna-edition (ED)", () => {
  it("prints a masthead with the date line, the number and the count", async () => {
    const edition = await render();
    expect(query(edition, "h1")?.textContent).toMatch(/выпуск$/);
    const dateline = query(edition, ".dateline")?.textContent?.replace(/\s+/g, " ").trim();
    expect(dateline).toContain("№ 48");
    expect(dateline).toContain("5 материалов");
  });

  it("leads with the marked story and its note, then the sections, the lesson and the brief", async () => {
    const edition = await render();
    expect(query(edition, "[data-place=lead] h3")?.textContent).toBe("Title w1");
    expect(query(edition, "[data-place=lead] .note")?.textContent).toContain("Matters to you");
    expect(queryAll(edition, "section.section h2").map((h) => h.textContent)).toEqual(["Экономика и труд", "Россия"]);
    expect(query(edition, "section.lesson .track")?.textContent).toMatch(/шаг\s1$/);
    expect(queryAll(edition, "section.brief li a").map((a) => a.getAttribute("href"))).toEqual(["#/f/w2"]);
    expect(queryAll(edition, "section.yesterday li a").map((a) => a.getAttribute("href"))).toEqual(["#/f/y1"]);
  });

  it("offers a chip per place of the edition, in print order", async () => {
    const edition = await render();
    const chips = queryAll(edition, "nav ui-chip").map((chip) => chip.textContent?.trim());
    expect(chips).toEqual(["Главное", "Экономика и труд", "Урок", "Россия", "Коротко"]);
  });

  it("says the progress with the same words to the eye and to a screen reader", async () => {
    const edition = await render({ readIds: ["w1", "e1"] });
    const bar = query(edition, "[role=progressbar]");
    expect(bar?.getAttribute("aria-valuetext")).toBe(progressText(2, 5, 6));
    expect(bar?.getAttribute("aria-valuenow")).toBe("2");
    expect(query(edition, ".progress-text")?.textContent).toBe(progressText(2, 5, 6));
    expect(query(edition, "[data-place=lead] .kicker")?.textContent).toContain("прочитано");
  });

  it("says when all is read", () => {
    expect(progressText(5, 5, 0)).toBe("Выпуск прочитан");
  });

  it("ends with what comes next and orders a run on request", async () => {
    const edition = await render();
    expect(query(edition, "section.end h2")?.textContent).toBe("На этом выпуск всё");
    expect(query(edition, "section.end [role=status]")?.textContent).toMatch(/следующая сборка/);
    const asked = capture(edition, "feed-refresh");
    await click(edition, query(edition, "section.end ui-button.refresh"));
    expect(asked).toHaveLength(1);
  });

  it("exposes only the tapped headline as the part the document names for the headline transition (MO-4)", async () => {
    const edition = await render();
    expect(queryAll(edition, "[part~=vt-headline]")).toHaveLength(0);
    const link = query<HTMLAnchorElement>(edition, "#h-e1 a");
    link?.addEventListener("click", (event) => event.preventDefault());
    await click(edition, link);
    expect(queryAll(edition, "[part~=vt-headline]").map((heading) => heading.id)).toEqual(["h-e1"]);
  });

  it("shows nothing for an empty page", async () => {
    const edition = await render({ items: [] });
    expect(query(edition, "h1")).toBeNull();
  });
});
