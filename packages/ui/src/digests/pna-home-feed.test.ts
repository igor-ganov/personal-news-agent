import { instantOf, type FeedItem, type FeedStatus, type TopicId } from "@pna/core";
import { afterEach, describe, expect, it } from "vitest";
import { capture, click, mount, query, queryAll, unmountAll } from "../testing/dom.js";
import { PnaHomeFeed, type FeedFilter } from "./pna-home-feed.js";

const AT = "2027-01-01T09:00:00.000Z";

const item = (id: string, over: Partial<FeedItem> = {}): FeedItem => ({
  id,
  kind: "news",
  topicId: "t1",
  topicTitle: "Италия",
  title: `Новость ${id}`,
  url: `https://example.org/${id}`,
  sourceTitle: "Il Post",
  publishedAt: instantOf("2027-01-01T07:00:00.000Z"),
  gist: "Суть",
  article: [],
  concepts: [],
  buildsOn: [],
  sources: [],
  addedAt: instantOf(AT),
  ...over,
});

const learning = (id: string, over: Partial<FeedItem> = {}): FeedItem =>
  item(id, { kind: "learning", topicId: "t2", topicTitle: "Психология", format: "article", publishedAt: undefined, ...over });

const STATUS: FeedStatus = {
  lastRunAt: instantOf(AT),
  nextRunAt: instantOf("2027-01-01T15:00:00.000Z"),
  pending: "none",
};

const render = async (over: Partial<PnaHomeFeed> = {}) => {
  const element = Object.assign(new PnaHomeFeed(), {
    items: [item("n1"), item("n2"), item("n3"), learning("l1")],
    status: STATUS,
    now: "2027-01-01T10:00:00.000Z",
    topics: [
      { id: "t1" as TopicId, title: "Италия" },
      { id: "t2" as TopicId, title: "Психология" },
    ],
    ...over,
  });
  return mount(element);
};

afterEach(unmountAll);

/** What the feed's notice says; its text lives in the notice's own shadow root. */
const notice = (feed: PnaHomeFeed, tone: string): string =>
  query<HTMLElement & { message: string }>(feed, `ui-notice[tone=${tone}]`)?.message ?? "";

describe("pna-home-feed — the cards", () => {
  it("mixes one learning item after every two news items, each card a link to its article", async () => {
    const feed = await render();
    const hrefs = queryAll<HTMLAnchorElement>(feed, "a.card").map((link) => link.getAttribute("href"));
    expect(hrefs).toEqual(["#/f/n1", "#/f/n2", "#/f/l1", "#/f/n3"]);
  });

  it("says a learning card is learning and names its direction; a compilation says so", async () => {
    const feed = await render({ items: [learning("l1"), learning("l2", { format: "compilation", url: "" })] });
    const kickers = queryAll(feed, "a.card .kind").map((one) => one.textContent?.trim());
    expect(kickers).toEqual(["Учёба · Психология", "Учёба · Психология · Подборка ИИ"]);
  });

  it("names a news card's topic, source and date", async () => {
    const feed = await render({ items: [item("n1")] });
    expect(query(feed, "a.card .kicker")?.textContent).toContain("Италия · Il Post");
  });

  it("puts every card in a list, named by its title", async () => {
    const feed = await render();
    expect(queryAll(feed, "ul.cards > li")).toHaveLength(4);
    const link = query(feed, "a.card");
    const title = link?.querySelector(".title");
    expect(link?.getAttribute("aria-labelledby")).toBe(title?.id);
  });
});

describe("pna-home-feed — the schedule (FD-8)", () => {
  it("says when it was updated and when the next run is due", async () => {
    const feed = await render();
    expect(query(feed, "[role=status].status")?.textContent).toMatch(/^Обновлено .+ · следующая сборка около .+/);
  });

  it("says an ordered run waits for the coworker, and the refresh cannot be pressed again", async () => {
    const feed = await render({ status: { ...STATUS, pending: "queued" } });
    expect(query(feed, ".status")?.textContent?.trim()).toBe("Заказано — коворкер заберёт в течение часа");
    expect(query(feed, "ui-button.refresh")?.hasAttribute("unavailable")).toBe(true);
  });

  it("says a run is being built", async () => {
    const feed = await render({ status: { ...STATUS, pending: "running" } });
    expect(query(feed, ".status")?.textContent?.trim()).toBe("Собирается…");
  });

  it("asks for a run on «Обновить»", async () => {
    const feed = await render();
    const asked = capture<null>(feed, "feed-refresh");
    await click(feed, query(feed, "ui-button.refresh"));
    expect(asked).toHaveLength(1);
  });
});

describe("pna-home-feed — empty", () => {
  it("says the feed was never built and when the first run comes", async () => {
    const feed = await render({ items: [], status: { nextRunAt: instantOf(AT), pending: "queued" } });
    expect(notice(feed, "empty")).toBe("Лента ещё не собиралась — первая сборка уже заказана. Здесь появятся новости и уроки по вашим темам");
  });

  it("says nothing matches the filters, and offers to drop them", async () => {
    const feed = await render({ items: [], kind: "learning" });
    expect(notice(feed, "empty")).toBe("Под эти фильтры ничего нет");
    const asked = capture<FeedFilter>(feed, "feed-filter");
    await click(feed, query(feed, "ui-notice ui-button.reset-all"));
    expect(asked).toEqual([{ kind: "all" }]);
  });

  it("says no topic is in the feed when every one is switched off, instead of promising a run", async () => {
    const feed = await render({ items: [], noTopics: true, status: { nextRunAt: instantOf(AT), pending: "none" } });
    expect(notice(feed, "empty")).toBe("Ни одна тема не показывается в ленте — включите «В ленте» в настройках темы");
  });

  it("does not repeat the status line when the first run is already ordered", async () => {
    const feed = await render({ items: [], status: { nextRunAt: instantOf(AT), pending: "queued" } });
    expect(notice(feed, "empty")).toBe("Лента ещё не собиралась — первая сборка уже заказана. Здесь появятся новости и уроки по вашим темам");
  });

  it("says why it could not load", async () => {
    const feed = await render({ items: [], error: "Сервер недоступен" });
    expect(notice(feed, "error")).toBe("Сервер недоступен");
    expect(notice(feed, "empty")).toBe("");
  });
});

describe("pna-home-feed — filters", () => {
  it("switches the kind and keeps the other filters", async () => {
    const feed = await render({ topic: "t1" as TopicId, since: "2026-12-28" });
    const asked = capture<FeedFilter>(feed, "feed-filter");
    const chips = queryAll(feed, ".kinds ui-chip");
    expect(chips.map((chip) => chip.textContent?.trim())).toEqual(["Все", "Новости", "Учёба"]);
    await click(feed, chips[2] ?? null);
    expect(asked).toEqual([{ kind: "learning", topic: "t1", since: "2026-12-28" }]);
  });

  it("offers every root topic and narrows to one", async () => {
    const feed = await render();
    const select = query<HTMLSelectElement>(feed, "select");
    expect([...(select?.options ?? [])].map((option) => option.textContent?.trim())).toEqual(["Все темы", "Италия", "Психология"]);
    const asked = capture<FeedFilter>(feed, "feed-filter");
    if (!select) throw new Error("no topic select");
    select.value = "t2";
    select.dispatchEvent(new Event("change"));
    expect(asked).toEqual([{ kind: "all", topic: "t2" }]);
  });

  it("shows the date filter's day and drops it when cleared", async () => {
    const feed = await render({ since: "2026-12-28" });
    const asked = capture<FeedFilter>(feed, "feed-filter");
    const field = query(feed, "ui-field.since");
    expect(field?.getAttribute("input-type")).toBe("date");
    field?.dispatchEvent(new CustomEvent("field-change", { detail: "", bubbles: true, composed: true }));
    expect(asked).toEqual([{ kind: "all" }]);
  });

  it("keeps the filters open while the reader works in them, even once they hold nothing", async () => {
    const feed = await render({ topic: "t1" as TopicId });
    const details = query<HTMLDetailsElement>(feed, "details");
    expect(details?.open).toBe(true);
    feed.topic = "";
    await feed.updateComplete;
    expect(details?.open).toBe(true);
  });

  it("offers to drop the topic and date inside the filters, and keeps the button in place when there is nothing to drop", async () => {
    const narrowed = await render({ topic: "t1" as TopicId });
    expect(query(narrowed, "details ui-button.reset")?.hasAttribute("unavailable")).toBe(false);
    unmountAll();
    const plain = await render({ kind: "learning" });
    expect(query(plain, "details ui-button.reset")?.hasAttribute("unavailable")).toBe(true);
  });

  it("does not announce a count when the load failed", async () => {
    const feed = await render({ items: [], error: "Сервер недоступен" });
    expect(query(feed, "p.visually-hidden[role=status]")?.textContent?.trim()).toBe("");
  });

  it("says in the folded filters what they hold", async () => {
    const feed = await render({ topic: "t1" as TopicId, since: "2026-12-28" });
    expect(query(feed, "summary")?.textContent).toMatch(/Италия · с 28 дек/);
  });
});

describe("pna-home-feed — pictures", () => {
  it("gives the lead card no empty poster when there is no picture, and keeps a fixed thumbnail for the rest", async () => {
    const feed = await render({ items: [item("n1"), item("n2")] });
    const [lead, second] = queryAll(feed, "a.card");
    expect(lead?.querySelector("ui-poster")).toBeNull();
    expect(second?.querySelector("ui-poster")?.getAttribute("label")).toBe("");
  });
});
