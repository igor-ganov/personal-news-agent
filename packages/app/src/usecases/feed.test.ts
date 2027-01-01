import { ok, type FeedProfile, type FeedStatus, type Result } from "@pna/core";
import { createKnownKeysStore, createSessionStore } from "@pna/auth";
import { createOwnedRepository, memoryStore } from "@pna/storage";
import { describe, expect, it } from "vitest";
import type { AppError } from "../errors.js";
import type { FeedGateway } from "../ports/feed.js";
import { fakeAuthClient } from "../testing/fake-auth.js";
import { harness, T0 } from "../testing/harness.js";
import { createAccountService } from "./account.js";
import { loadFeed, pushFeedProfile, refreshFeed, watchFeedProfile } from "./feed.js";
import { syncNow } from "./sync.js";
import { addTopic, editTopic } from "./topics.js";

const STATUS: FeedStatus = { nextRunAt: T0, pending: "queued" };

/** A gateway that records every profile it was handed. */
const recordingFeed = (answer: Result<FeedStatus, AppError> = ok(STATUS)) => {
  const pushed: FeedProfile[] = [];
  const gateway: FeedGateway = {
    pushProfile: async (profile) => {
      pushed.push(profile);
      return answer;
    },
    list: async () => ok({ items: [], status: STATUS }),
    item: async () => ({ ok: false, error: { kind: "not_found", message: "нет" } }),
    refresh: async () => ok({ ...STATUS, pending: "queued" }),
  };
  return { gateway, pushed };
};

const signedIn = async (feed: FeedGateway) => {
  const h = harness();
  const kv = memoryStore();
  const service = createAccountService({
    client: fakeAuthClient().client,
    sessions: createSessionStore(kv),
    keys: createKnownKeysStore(kv),
    repository: createOwnedRepository(kv),
    store: h.ctx.store,
  });
  await service.register({ email: "reader@example.com" });
  return { ...h, ctx: { ...h.ctx, deps: { ...h.ctx.deps, account: service, feed } } };
};

describe("pushFeedProfile", () => {
  it("sends the profile built from the topics, once while it stays the same", async () => {
    const { gateway, pushed } = recordingFeed();
    const { ctx } = await signedIn(gateway);
    addTopic(ctx, { parentId: null, title: "Италия" });

    expect(await pushFeedProfile(ctx)).toBe("pushed");
    expect(await pushFeedProfile(ctx)).toBe("unchanged");
    expect(pushed).toHaveLength(1);
    expect(pushed[0]?.news.map((topic) => topic.title)).toEqual(["Италия"]);
  });

  it("sends again when a topic's place in the feed changes", async () => {
    const { gateway, pushed } = recordingFeed();
    const { ctx } = await signedIn(gateway);
    const added = addTopic(ctx, { parentId: null, title: "Психология" });
    if (!added.ok) throw new Error("expected a topic");
    await pushFeedProfile(ctx);

    editTopic(ctx, added.value.id, { feed: "learning" });

    expect(await pushFeedProfile(ctx)).toBe("pushed");
    expect(pushed[1]).toMatchObject({ news: [], learning: [{ title: "Психология" }] });
  });

  it("tells whoever watches that the server has new interests, so a shown feed can look again", async () => {
    const { gateway } = recordingFeed();
    const { ctx } = await signedIn(gateway);
    const heard: string[] = [];
    const stop = watchFeedProfile(ctx, (status) => heard.push(status.pending));
    const added = addTopic(ctx, { parentId: null, title: "Италия" });
    if (!added.ok) throw new Error("expected a topic");

    await pushFeedProfile(ctx);
    await pushFeedProfile(ctx);
    stop();
    editTopic(ctx, added.value.id, { title: "Рим" });
    await pushFeedProfile(ctx);

    expect(heard).toEqual(["queued"]);
  });

  it("does not send when nobody is signed in", async () => {
    const { gateway, pushed } = recordingFeed();
    const h = harness();
    const ctx = { ...h.ctx, deps: { ...h.ctx.deps, feed: gateway } };

    expect(await pushFeedProfile(ctx)).toBe("skipped");
    expect(pushed).toHaveLength(0);
  });

  it("tries again next time when the server refused it", async () => {
    const { gateway, pushed } = recordingFeed({ ok: false, error: { kind: "network", message: "нет сети" } });
    const { ctx } = await signedIn(gateway);

    expect(await pushFeedProfile(ctx)).toBe("нет сети");
    expect(await pushFeedProfile(ctx)).toBe("нет сети");
    expect(pushed).toHaveLength(2);
  });

  it("is sent by a sync, so a topic edited anywhere reaches the server", async () => {
    const { gateway, pushed } = recordingFeed();
    const { ctx } = await signedIn(gateway);
    addTopic(ctx, { parentId: null, title: "Генуя" });

    expect(await syncNow(ctx)).toBe("synced");

    expect(pushed.map((profile) => profile.news.map((topic) => topic.title))).toEqual([["Генуя"]]);
  });
});

describe("loadFeed and refreshFeed", () => {
  it("say why when the build has no feed to ask", async () => {
    const { ctx } = harness();
    const page = await loadFeed(ctx, {});
    const refreshed = await refreshFeed(ctx);
    expect(page.ok).toBe(false);
    expect(refreshed.ok).toBe(false);
  });

  it("pass the query on and hand back the page", async () => {
    const { gateway } = recordingFeed();
    const { ctx } = await signedIn(gateway);
    const page = await loadFeed(ctx, { kind: "news" });
    expect(page).toEqual({ ok: true, value: { items: [], status: STATUS } });
  });
});
