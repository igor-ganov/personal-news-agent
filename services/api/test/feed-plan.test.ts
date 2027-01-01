import { describe, expect, it } from "vitest";
import { instantOf, type FeedProfile, type FeedTopicProfile } from "@pna/core";
import type { FeedResultPayload } from "@pna/agent";
import { planFeed, type FeedHistoryItem } from "../src/feed/plan.js";
import { checkFeed } from "../src/feed/check.js";

const NOW = instantOf("2026-11-01T12:00:00.000Z");

const topic = (id: string): FeedTopicProfile => ({
  id,
  title: id,
  brief: "",
  focus: [],
  excludes: [],
  language: "ru",
  level: "intermediate",
});

const profile: FeedProfile = {
  version: 1,
  news: [topic("genoa"), topic("ukraine"), topic("ai")],
  learning: [topic("psy"), topic("mgmt"), topic("sec"), topic("ai")],
};

const learned = (topicId: string, addedAt: string, concepts: string[], title = `${topicId} item`): FeedHistoryItem => ({
  kind: "learning",
  topicId,
  urlKey: `${topicId}.example/${addedAt}`,
  concepts,
  title,
  addedAt: instantOf(addedAt),
});

describe("planFeed", () => {
  it("gives every news topic the same quota", () => {
    const plan = planFeed(profile, { items: [] }, NOW);
    expect(plan.news.map((n) => [n.topic.id, n.quota])).toEqual([["genoa", 2], ["ukraine", 2], ["ai", 2]]);
  });

  it("serves the learning tracks that waited longest, three per run, never-served first", () => {
    const plan = planFeed(
      profile,
      { items: [learned("psy", "2026-10-31T00:00:00Z", ["a"]), learned("mgmt", "2026-10-20T00:00:00Z", ["b"])] },
      NOW,
    );
    expect(plan.learning.map((t) => t.topic.id)).toEqual(["sec", "ai", "mgmt"]);
  });

  it("tells a track what it covered and its recent items, newest first", () => {
    const plan = planFeed(
      { ...profile, learning: [topic("psy")] },
      {
        items: [
          learned("psy", "2026-10-01T00:00:00Z", ["attachment", "cbt"], "first"),
          learned("psy", "2026-10-10T00:00:00Z", ["cbt", "schemas"], "second"),
        ],
      },
      NOW,
    );
    expect(plan.learning[0]?.covered).toEqual(["cbt", "schemas", "attachment"]);
    expect(plan.learning[0]?.recent.map((r) => r.title)).toEqual(["second", "first"]);
  });

  it("opens the window at the last run but never shorter than a day, and lists pages of the last 60 days", () => {
    const old = { ...learned("psy", "2026-08-01T00:00:00Z", []), urlKey: "old.example/x" };
    const recent = { ...learned("psy", "2026-10-30T00:00:00Z", []), urlKey: "new.example/y" };
    const plan = planFeed(profile, { lastWindowTo: instantOf("2026-11-01T06:00:00.000Z"), items: [old, recent] }, NOW);
    expect(plan.window).toEqual({ from: "2026-10-31T12:00:00.000Z", to: NOW });
    expect(plan.seenUrls).toEqual(["new.example/y"]);
    const late = planFeed(profile, { lastWindowTo: instantOf("2026-10-29T12:00:00.000Z"), items: [] }, NOW);
    expect(late.window.from).toBe("2026-10-29T12:00:00.000Z");
  });
});

const block = (text: string) => ({ kind: "paragraph" as const, text, items: [], by: "", value: "" });
const news = (topicId: string, url: string, published = "2026-11-01T08:00:00Z") => ({
  topic_id: topicId,
  title: `${topicId} story`,
  url,
  source_title: "Source",
  published_at: published,
  gist: "gist",
  article: [block("a"), block("b"), block("c")],
  note: "",
  terms: [] as { term: string; explanation: string }[],
});
const lesson = (over: Partial<FeedResultPayload["learning"][number]> = {}): FeedResultPayload["learning"][number] => ({
  track_id: "psy",
  format: "article",
  title: "Lesson",
  url: "https://psy.example/deeper",
  source_title: "Psy",
  gist: "gist",
  article: [block("a"), block("b"), block("c")],
  concepts: ["new concept"],
  builds_on: [],
  sources: [],
  note: "",
  terms: [],
  ...over,
});

describe("checkFeed", () => {
  const input = planFeed(
    { version: 1, news: [topic("genoa"), topic("ai")], learning: [topic("psy")] },
    { items: [{ ...learned("psy", "2026-10-30T00:00:00Z", ["cbt"]), urlKey: "seen.example/page" }] },
    NOW,
  );
  const good: FeedResultPayload = {
    news: [news("genoa", "https://genoa.example/1"), news("ai", "https://ai.example/1")],
    learning: [lesson()],
    gaps: [],
    lead: "https://genoa.example/1",
  };

  it("accepts a balanced, fresh, new result", () => {
    expect(checkFeed(input, good)).toEqual([]);
  });

  it("refuses a topic over its quota and a topic that is not in the run", () => {
    const problems = checkFeed(input, {
      ...good,
      news: [...good.news, news("ai", "https://ai.example/2"), news("ai", "https://ai.example/3"), news("sport", "https://s.example/1")],
    });
    expect(problems.join("\n")).toContain("ai: 3 stories, quota 2");
    expect(problems.join("\n")).toContain("sport");
  });

  it("refuses repeats, pages already shown, plain http and stale or undated news", () => {
    const problems = checkFeed(input, {
      ...good,
      news: [
        news("genoa", "https://www.seen.example/page/"),
        news("ai", "http://ai.example/1"),
      ],
      learning: [lesson({ url: "https://ai.example/1" })],
    }).join("\n");
    expect(problems).toContain("already shown");
    expect(problems).toContain("https");
    const dated = checkFeed(input, { ...good, news: [news("genoa", "https://g.example/2", ""), news("ai", "https://a.example/2", "2026-10-20")] }).join("\n");
    expect(dated).toContain("no published_at");
    expect(dated).toContain("older than the window");
  });

  it("refuses a missing topic unless a gap says why", () => {
    const missing = { ...good, news: [news("ai", "https://ai.example/1")], lead: "https://ai.example/1" };
    expect(checkFeed(input, missing).join("\n")).toContain("genoa: no stories and no gap");
    expect(checkFeed(input, { ...missing, gaps: [{ topic_id: "genoa", reason: "quiet day" }] })).toEqual([]);
  });

  it("holds learning items to their track, format and novelty", () => {
    const problems = checkFeed(input, {
      ...good,
      learning: [
        lesson({ track_id: "mgmt" }),
        lesson({ url: "", title: "No url" }),
        lesson({ format: "compilation", url: "", sources: [{ title: "one", url: "https://x.example" }] }),
        lesson({ url: "https://psy.example/again", concepts: ["cbt"] }),
      ],
    }).join("\n");
    expect(problems).toContain("mgmt");
    expect(problems).toContain("needs its url");
    expect(problems).toContain("at least 6 blocks");
    expect(problems).toContain("at least 2 sources");
    expect(problems).toContain("nothing new");
  });

  it("holds notes to one short line (NT-2)", () => {
    const long = { ...news("genoa", "https://genoa.example/1"), note: "x".repeat(141) };
    const lines = lesson({ note: "one\ntwo" });
    const problems = checkFeed(input, { ...good, news: [long, good.news[1]!], learning: [lines] }).join("\n");
    expect(problems).toContain("note is 141 characters, at most 140");
    expect(problems).toContain("note must be one line");
    const fine = { ...news("genoa", "https://genoa.example/1"), note: "x".repeat(140) };
    expect(checkFeed(input, { ...good, news: [fine, good.news[1]!] })).toEqual([]);
  });

  it("accepts only terms that occur in the item's text, at most 3, explained (NT-2)", () => {
    const text = { ...block("Energy operators used Rolling  Blackouts overnight.") };
    const term = (t: string, explanation = "Power cut by turns.") => ({ term: t, explanation });
    const item = (terms: { term: string; explanation: string }[]) => ({ ...news("genoa", "https://genoa.example/1"), article: [text, block("b"), block("c")], terms });
    expect(checkFeed(input, { ...good, news: [item([term("rolling blackouts")]), good.news[1]!] })).toEqual([]);
    const problems = checkFeed(input, {
      ...good,
      news: [item([term("load shedding"), term("gist", ""), term("overnight"), term("overnight")]), good.news[1]!],
      learning: [lesson({ terms: [term("gist", "y".repeat(301))] })],
    }).join("\n");
    expect(problems).toContain("\"load shedding\" does not occur");
    expect(problems).toContain("at most 3 terms");
    expect(problems).toContain("\"gist\" needs an explanation");
    expect(problems).toContain("\"overnight\" appears twice");
    expect(problems).toContain("explanation of \"gist\" is 301 characters, at most 300");
  });

  it("refuses a term the reader could never tap: only in a list, or inside another word (NT-2)", () => {
    const term = (t: string) => ({ term: t, explanation: "Explained." });
    const listed = {
      ...news("genoa", "https://genoa.example/1"),
      article: [block("Plain words."), { kind: "points" as const, text: "", items: ["Rolling blackouts"], by: "", value: "" }, block("c")],
      terms: [term("rolling blackouts")],
    };
    const inside = { ...news("genoa", "https://genoa.example/1"), article: [block("The mainline held."), block("b"), block("c")], terms: [term("line")] };
    expect(checkFeed(input, { ...good, news: [listed, good.news[1]!] }).join("\n")).toContain("\"rolling blackouts\" does not occur");
    expect(checkFeed(input, { ...good, news: [inside, good.news[1]!] }).join("\n")).toContain("\"line\" does not occur");
  });

  it("needs the lead to be one of the news items (NT-2)", () => {
    expect(checkFeed(input, { ...good, lead: "https://other.example/x" }).join("\n")).toContain("lead must be the url of a news item");
    expect(checkFeed(input, { ...good, lead: "" }).join("\n")).toContain("lead must be the url of a news item");
    const quiet = { ...good, news: [], gaps: [{ topic_id: "genoa", reason: "quiet" }, { topic_id: "ai", reason: "quiet" }] };
    expect(checkFeed(input, { ...quiet, lead: "" })).toEqual([]);
  });

  it("refuses a short news article", () => {
    const short = { ...news("genoa", "https://genoa.example/1"), article: [block("a")] };
    expect(checkFeed(input, { ...good, news: [short, good.news[1]!] }).join("\n")).toContain("at least 3 blocks");
  });
});
