import { describe, expect, it } from "vitest";
import { focusId, type TopicId } from "../model/ids.js";
import type { Topic } from "../model/topic.js";
import { instantOf } from "../time/instant.js";
import { feedProfile, feedRoleOf, storyKey } from "./profile.js";

const T0 = instantOf("2026-10-01T00:00:00Z");

const topic = (id: string, over: Partial<Topic> = {}): Topic => ({
  id: id as TopicId,
  parentId: null,
  title: id,
  brief: `${id} brief`,
  focusAreas: [],
  excludes: [],
  language: "ru",
  level: "intermediate",
  createdAt: T0,
  updatedAt: T0,
  ...over,
});

const mapOf = (...topics: Topic[]) => Object.fromEntries(topics.map((t) => [t.id, t]));

describe("feedRoleOf", () => {
  it("treats a topic without a role as news and learning", () => {
    expect(feedRoleOf(topic("a"))).toBe("both");
    expect(feedRoleOf(topic("a", { feed: "off" }))).toBe("off");
  });
});

describe("feedProfile", () => {
  it("puts each root topic into news, learning or both by its role, and skips the ones turned off", () => {
    const profile = feedProfile(
      mapOf(
        topic("genoa", { feed: "news" }),
        topic("psy", { feed: "learning", createdAt: instantOf("2026-10-02T00:00:00Z") }),
        topic("ai", { createdAt: instantOf("2026-10-03T00:00:00Z") }),
        topic("old", { feed: "off" }),
      ),
    );
    expect(profile.news.map((t) => t.id)).toEqual(["genoa", "ai"]);
    expect(profile.learning.map((t) => t.id)).toEqual(["psy", "ai"]);
  });

  it("folds focus areas and sub-topics into the root's focus, and keeps excludes of the whole branch", () => {
    const root = topic("ai", {
      focusAreas: [{ id: focusId("f1"), title: "Agents", detail: "tool use", weight: 5 }],
      excludes: ["hype"],
    });
    const child = topic("mcp", {
      parentId: root.id,
      title: "MCP",
      focusAreas: [{ id: focusId("f2"), title: "Servers", detail: "", weight: 3 }],
      excludes: ["listicles"],
    });
    const [ai] = feedProfile(mapOf(root, child)).news;
    expect(ai?.focus).toEqual(["Agents — tool use", "MCP", "MCP: Servers"]);
    expect(ai?.excludes).toEqual(["hype", "listicles"]);
    expect(ai?.title).toBe("ai");
  });

  it("is stable, so an unchanged tree gives an identical profile", () => {
    const topics = mapOf(topic("a"), topic("b"));
    expect(JSON.stringify(feedProfile(topics))).toBe(JSON.stringify(feedProfile({ ...topics })));
  });
});

describe("storyKey", () => {
  it("names a page without scheme, www, query or trailing slash", () => {
    expect(storyKey("https://www.Example.com/a/b/?utm=1#x")).toBe("example.com/a/b");
    expect(storyKey("not a url")).toBe("not a url");
  });
});
