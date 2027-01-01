import type { DigestId, LessonId, ProgramId, TopicId } from "@pna/core";
import { describe, expect, it } from "vitest";
import { HOME, parseRoute, routeHref, sameRoute, TOPICS } from "./route.js";

describe("parseRoute", () => {
  it("maps the empty hash to the feed with no filters", () => {
    expect(HOME).toEqual({ name: "feed", kind: "all" });
    expect(parseRoute("")).toEqual(HOME);
    expect(parseRoute("#")).toEqual(HOME);
    expect(parseRoute("#/")).toEqual(HOME);
  });

  it("keeps the topic list at its own address", () => {
    expect(parseRoute("#/topics")).toEqual(TOPICS);
    expect(routeHref(TOPICS)).toBe("#/topics");
  });

  it("parses a topic with its tab", () => {
    expect(parseRoute("#/t/topic_1/skills")).toEqual({
      name: "topic",
      topicId: "topic_1",
      tab: "skills",
    });
  });

  it("defaults to the news tab", () => {
    expect(parseRoute("#/t/topic_1")).toMatchObject({ tab: "news" });
    expect(parseRoute("#/t/topic_1?tab=nonsense")).toMatchObject({ tab: "news" });
  });

  it("parses programs, lessons and settings", () => {
    expect(parseRoute("#/p/program_2")).toEqual({ name: "program", programId: "program_2" });
    expect(parseRoute("#/l/lesson_3")).toEqual({ name: "lesson", lessonId: "lesson_3" });
    expect(parseRoute("#/settings")).toEqual({ name: "settings" });
  });

  it("decodes ids that were escaped in the url", () => {
    expect(parseRoute("#/t/topic%2F1")).toMatchObject({ topicId: "topic/1" });
  });

  it("falls back to the feed for anything unrecognised", () => {
    expect(parseRoute("#/nope")).toEqual(HOME);
    expect(parseRoute("#/t/")).toEqual(HOME);
    expect(parseRoute("#/p")).toEqual(HOME);
  });
});

describe("routeHref", () => {
  it("round-trips every route", () => {
    const routes = [
      HOME,
      TOPICS,
      { name: "topic", topicId: "topic_1" as TopicId, tab: "sources" } as const,
      { name: "program", programId: "program_1" as ProgramId } as const,
      { name: "lesson", lessonId: "lesson_1" as LessonId } as const,
      { name: "settings" } as const,
    ];
    for (const route of routes) {
      expect(parseRoute(routeHref(route))).toEqual(route);
    }
  });

  it("escapes ids", () => {
    expect(routeHref({ name: "lesson", lessonId: "a/b" as LessonId })).toBe("#/l/a%2Fb");
  });
});

describe("sameRoute", () => {
  it("compares by destination, not by identity", () => {
    expect(sameRoute(HOME, { name: "feed", kind: "all" })).toBe(true);
    expect(sameRoute(TOPICS, { name: "topics" })).toBe(true);
    expect(
      sameRoute(
        { name: "topic", topicId: "t" as TopicId, tab: "news" },
        { name: "topic", topicId: "t" as TopicId, tab: "skills" },
      ),
    ).toBe(false);
  });
});

describe("маршрут аккаунта", () => {
  it("разбирается и собирается обратно", () => {
    expect(parseRoute("#/account")).toEqual({ name: "account" });
    expect(routeHref({ name: "account" })).toBe("#/account");
  });
});

describe("article route", () => {
  it("names one item of one digest and survives the round trip", () => {
    const route = { name: "article", digestId: "d/1" as DigestId, index: 2 } as const;
    expect(routeHref(route)).toBe("#/a/d%2F1/2");
    expect(parseRoute(routeHref(route))).toEqual(route);
  });

  it("falls back home when the item number is not a number", () => {
    expect(parseRoute("#/a/d1/x")).toEqual(HOME);
    expect(parseRoute("#/a/d1")).toEqual(HOME);
    expect(parseRoute("#/a/d1/-1")).toEqual(HOME);
  });
});

describe("everything a screen shows lives in the path", () => {
  const t = "topic_1" as TopicId;

  it("puts the topic tab in the path, and still reads the old query links", () => {
    expect(routeHref({ name: "topic", topicId: t, tab: "skills" })).toBe("#/t/topic_1/skills");
    expect(parseRoute("#/t/topic_1/sources")).toEqual({ name: "topic", topicId: t, tab: "sources" });
    expect(parseRoute("#/t/topic_1?tab=about")).toEqual({ name: "topic", topicId: t, tab: "about" });
  });

  it("keeps the digest being read", () => {
    const route = { name: "topic", topicId: t, tab: "news", digestId: "d 1" as DigestId } as const;
    expect(routeHref(route)).toBe("#/t/topic_1/news/d%201");
    expect(parseRoute(routeHref(route))).toEqual(route);
  });

  it("still opens links from when news had periods: the period is skipped, the digest kept", () => {
    expect(parseRoute("#/t/topic_1/news/week/d1")).toEqual({ name: "topic", topicId: t, tab: "news", digestId: "d1" });
    expect(parseRoute("#/t/topic_1/news/month")).toEqual({ name: "topic", topicId: t, tab: "news" });
  });

  it("keeps an open form: a new program, editing the topic, a new subtopic, adding a source, the blocked list", () => {
    const actions = [
      ["skills", "new"],
      ["about", "edit"],
      ["about", "new"],
      ["sources", "add"],
      ["sources", "blocked"],
    ] as const;
    for (const [tab, action] of actions) {
      const route = { name: "topic", topicId: t, tab, action } as const;
      expect(routeHref(route)).toBe(`#/t/topic_1/${tab}/${action}`);
      expect(parseRoute(routeHref(route))).toEqual(route);
    }
  });

  it("ignores an action the tab does not have", () => {
    expect(parseRoute("#/t/topic_1/skills/edit")).toEqual({ name: "topic", topicId: t, tab: "skills" });
  });

  it("keeps the folded branches of the topic tree", () => {
    const route = { name: "topics", closed: ["a/1" as TopicId, "b,c" as TopicId] } as const;
    expect(routeHref(route)).toBe("#/topics?closed=a%2F1,b%2Cc");
    expect(parseRoute(routeHref(route))).toEqual(route);
    expect(routeHref({ name: "topics", closed: [] })).toBe("#/topics");
    expect(parseRoute("#/topics?closed=")).toEqual(TOPICS);
  });

  it("still opens the folded tree from when the topic list was the home", () => {
    expect(parseRoute("#/?closed=a%2F1")).toEqual({ name: "topics", closed: ["a/1"] });
    expect(parseRoute("#/?closed=")).toEqual(HOME);
  });

  it("keeps the new-topic form and the open quiz", () => {
    expect(parseRoute("#/new")).toEqual({ name: "new-topic" });
    expect(routeHref({ name: "new-topic" })).toBe("#/new");
    const quiz = { name: "lesson", lessonId: "l1" as LessonId, quiz: true } as const;
    expect(routeHref(quiz)).toBe("#/l/l1/quiz");
    expect(parseRoute("#/l/l1/quiz")).toEqual(quiz);
    expect(parseRoute("#/l/l1")).toEqual({ name: "lesson", lessonId: "l1" });
  });
});

describe("the merged news of every topic", () => {
  it("has its own place, with the gathering being read", () => {
    expect(routeHref({ name: "news" })).toBe("#/news");
    expect(parseRoute("#/news")).toEqual({ name: "news" });
    const route = { name: "news", batch: "feed 1" } as const;
    expect(routeHref(route)).toBe("#/news/feed%201");
    expect(parseRoute(routeHref(route))).toEqual(route);
  });

  it("still opens links from when it lived at #/feed", () => {
    expect(parseRoute("#/feed")).toEqual({ name: "news" });
    expect(parseRoute("#/feed/feed%201")).toEqual({ name: "news", batch: "feed 1" });
  });
});

describe("the feed", () => {
  const t = "topic/1" as TopicId;

  it("puts every filter in the path, and the unfiltered feed at the root", () => {
    expect(routeHref({ name: "feed", kind: "all" })).toBe("#/");
    const route = { name: "feed", kind: "learning", topic: t, since: "2026-12-28" } as const;
    expect(routeHref(route)).toBe("#/feed/learning/topic%2F1/2026-12-28");
    expect(parseRoute(routeHref(route))).toEqual(route);
    expect(routeHref({ name: "feed", kind: "news" })).toBe("#/feed/news/all/all");
    expect(parseRoute("#/feed/news/all/all")).toEqual({ name: "feed", kind: "news" });
    expect(routeHref({ name: "feed", kind: "all", since: "2026-12-01" })).toBe("#/feed/all/all/2026-12-01");
  });

  it("ignores a filter it cannot read, and keeps the rest", () => {
    expect(parseRoute("#/feed/rumours/all/all")).toEqual({ name: "feed", kind: "all" });
    expect(parseRoute("#/feed/news/all/yesterday")).toEqual({ name: "feed", kind: "news" });
    expect(parseRoute("#/feed/news/all/2026-13-45")).toEqual({ name: "feed", kind: "news" });
    expect(parseRoute("#/feed/all/t1")).toEqual({ name: "feed", kind: "all", topic: "t1" });
  });

  it("keeps an open term explainer and the edition's end in the path (NT-5, ED-12)", () => {
    const term = { name: "feed-item", itemId: "a b", term: 2 } as const;
    expect(routeHref(term)).toBe("#/f/a%20b/t/2");
    expect(parseRoute("#/f/a%20b/t/2")).toEqual(term);
    expect(parseRoute("#/f/x/t/nope")).toEqual({ name: "feed-item", itemId: "x" });
    expect(routeHref({ name: "feed", kind: "all", at: "end" })).toBe("#/at/end");
    expect(parseRoute("#/at/end")).toEqual({ name: "feed", kind: "all", at: "end" });
    expect(parseRoute("#/at/elsewhere")).toEqual({ name: "feed", kind: "all" });
  });

  it("opens one item of the feed by its id", () => {
    const route = { name: "feed-item", itemId: "a b" } as const;
    expect(routeHref(route)).toBe("#/f/a%20b");
    expect(parseRoute(routeHref(route))).toEqual(route);
    expect(parseRoute("#/f")).toEqual(HOME);
  });

  it("keeps the year recaps and one topic's recap at their own addresses", () => {
    expect(parseRoute("#/recaps")).toEqual({ name: "recaps" });
    expect(routeHref({ name: "recaps" })).toBe("#/recaps");
    const route = { name: "recap", topicId: "topic 1", year: 2026 } as const;
    expect(routeHref(route)).toBe("#/recaps/topic%201/2026");
    expect(parseRoute(routeHref(route))).toEqual(route);
  });

  it("falls back to the recap list for a recap address it cannot read", () => {
    expect(parseRoute("#/recaps/topic_1")).toEqual({ name: "recaps" });
    expect(parseRoute("#/recaps/topic_1/last-year")).toEqual({ name: "recaps" });
    expect(parseRoute("#/recaps/%E0/2026")).toEqual({ name: "recaps" });
    const odd = { name: "recap", topicId: "a/b %c", year: 2026 } as const;
    expect(parseRoute(routeHref(odd))).toEqual(odd);
  });
});
