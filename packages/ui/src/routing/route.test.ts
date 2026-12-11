import type { DigestId, LessonId, ProgramId, TopicId } from "@pna/core";
import { describe, expect, it } from "vitest";
import { HOME, parseRoute, routeHref, sameRoute } from "./route.js";

describe("parseRoute", () => {
  it("maps the empty hash to the topic list", () => {
    expect(parseRoute("")).toEqual(HOME);
    expect(parseRoute("#")).toEqual(HOME);
    expect(parseRoute("#/")).toEqual(HOME);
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

  it("falls back home for anything unrecognised", () => {
    expect(parseRoute("#/nope")).toEqual(HOME);
    expect(parseRoute("#/t/")).toEqual(HOME);
    expect(parseRoute("#/p")).toEqual(HOME);
  });
});

describe("routeHref", () => {
  it("round-trips every route", () => {
    const routes = [
      HOME,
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
    expect(sameRoute(HOME, { name: "topics" })).toBe(true);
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
    expect(routeHref(route)).toBe("#/?closed=a%2F1,b%2Cc");
    expect(parseRoute(routeHref(route))).toEqual(route);
    expect(routeHref({ name: "topics", closed: [] })).toBe("#/");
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

describe("the feed", () => {
  it("has its own place, with the gathering being read", () => {
    expect(routeHref({ name: "feed" })).toBe("#/feed");
    expect(parseRoute("#/feed")).toEqual({ name: "feed" });
    const route = { name: "feed", batch: "feed 1" } as const;
    expect(routeHref(route)).toBe("#/feed/feed%201");
    expect(parseRoute(routeHref(route))).toEqual(route);
  });
});
