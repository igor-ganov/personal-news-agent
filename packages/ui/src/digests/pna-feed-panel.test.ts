import type { Digest, DigestId, DigestItem, FeedBatch, TopicId } from "@pna/core";
import { afterEach, describe, expect, it } from "vitest";
import { capture, click, mount, query, queryAll, text, unmountAll } from "../testing/dom.js";
import { PnaFeedPanel } from "./pna-feed-panel.js";

const item = (url: string, publishedAt: string): DigestItem => ({
  title: `Новость ${url}`,
  url,
  sourceTitle: "Источник",
  publishedAt: publishedAt as never,
  summary: "Коротко",
  relevance: "",
  tags: [],
});

const window = { from: "2026-12-10T08:00:00.000Z" as never, to: "2026-12-11T08:00:00.000Z" as never };

const digest = (id: string, topicId: string, items: DigestItem[]): Digest => ({
  id: id as DigestId,
  topicId: topicId as TopicId,
  period: "day",
  window,
  generatedAt: window.to,
  headline: "",
  summary: "",
  sections: [{ title: "s", items }],
  sourceIds: [],
  batch: "b2",
});

const fresh: FeedBatch = {
  id: "b2",
  window,
  digests: [
    digest("d1", "rust", [item("https://a/1", "2026-12-10T09:00:00Z")]),
    digest("d2", "go", [item("https://b/1", "2026-12-11T07:00:00Z")]),
  ],
};
const older: FeedBatch = { id: "b1", window, digests: [digest("d0", "rust", [item("https://c/1", "2026-12-09T09:00:00Z")])] };

const render = async (over: Partial<PnaFeedPanel> = {}) => {
  const element = new PnaFeedPanel();
  Object.assign(element, { topicTitles: { rust: "Rust", go: "Go" }, ...over });
  return mount(element);
};

const cards = (element: PnaFeedPanel) => queryAll<HTMLAnchorElement>(element, "a.card");

afterEach(unmountAll);

describe("pna-feed-panel", () => {
  it("merges the newest gathering of every topic into one feed, newest news first, each card naming its topic", async () => {
    const element = await render({ batches: [fresh, older] });
    expect(cards(element).map((a) => a.getAttribute("href"))).toEqual(["#/a/d2/0", "#/a/d1/0"]);
    expect(cards(element)[0]?.textContent).toContain("Go");
    expect(cards(element)[1]?.textContent).toContain("Rust");
  });

  it("opens an older gathering the screen hands it, and asks for one on a chip", async () => {
    const element = await render({ batches: [fresh, older] });
    const asked = capture<string>(element, "feed-select");
    await click(element, queryAll(element, ".history-items ui-chip")[1] ?? null);
    expect(asked).toEqual(["b1"]);

    element.selected = "b1";
    await element.updateComplete;
    expect(cards(element).map((a) => a.getAttribute("href"))).toEqual(["#/a/d0/0"]);
  });

  it("asks for a new feed since the moment it was given", async () => {
    const element = await render({ since: "2026-12-11T08:00:00.000Z" });
    const asked = capture<string>(element, "feed-request");
    await click(element, query(query(element, "pna-since") as never, ".go"));
    expect(asked).toEqual(["2026-12-11T08:00:00.000Z"]);
  });

  it("says how many topics are still being gathered", async () => {
    const element = await render({ busy: true, running: 2, total: 3 });
    expect(query<HTMLElement & { label: string }>(element, "ui-task-status")?.label).toBe(
      "Собираю ленту — осталось 2 из 3 тем",
    );
  });

  it("explains an empty feed", async () => {
    const element = await render();
    expect(query(element, "ui-notice")?.getAttribute("tone")).toBe("empty");
    expect(text(element)).not.toContain("История");
  });
});
