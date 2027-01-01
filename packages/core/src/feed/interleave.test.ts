import { describe, expect, it } from "vitest";
import { instantOf } from "../time/instant.js";
import type { FeedItem, FeedKind } from "./item.js";
import { interleaveFeed } from "./interleave.js";

const item = (id: string, kind: FeedKind, addedAt = "2027-01-01T10:00:00.000Z"): FeedItem => ({
  id,
  kind,
  topicId: "t",
  topicTitle: "T",
  title: id,
  url: "",
  sourceTitle: "",
  gist: "",
  article: [],
  concepts: [],
  buildsOn: [],
  sources: [],
  addedAt: instantOf(addedAt),
});

const ids = (items: readonly FeedItem[]): string[] => items.map((one) => one.id);

describe("interleaveFeed", () => {
  it("puts one learning item after every two news items", () => {
    const items = [item("n1", "news"), item("n2", "news"), item("n3", "news"), item("n4", "news"), item("l1", "learning"), item("l2", "learning")];
    expect(ids(interleaveFeed(items))).toEqual(["n1", "n2", "l1", "n3", "n4", "l2"]);
  });

  it("keeps what is left of either kind at the end, in its order", () => {
    const items = [item("l1", "learning"), item("n1", "news"), item("l2", "learning"), item("l3", "learning")];
    expect(ids(interleaveFeed(items))).toEqual(["n1", "l1", "l2", "l3"]);
    expect(ids(interleaveFeed([item("n1", "news"), item("n2", "news"), item("n3", "news")]))).toEqual(["n1", "n2", "n3"]);
  });

  it("keeps newer runs above older ones: each run is interleaved on its own", () => {
    const newer = "2027-01-02T10:00:00.000Z";
    const items = [item("n1", "news", newer), item("l1", "learning", newer), item("n0", "news"), item("l0", "learning")];
    expect(ids(interleaveFeed(items))).toEqual(["n1", "l1", "n0", "l0"]);
  });

  it("is empty for an empty feed", () => {
    expect(interleaveFeed([])).toEqual([]);
  });
});
