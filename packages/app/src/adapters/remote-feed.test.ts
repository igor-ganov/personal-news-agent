import { instantOf, ok } from "@pna/core";
import type { FeedClient } from "@pna/auth";
import { describe, expect, it } from "vitest";
import { createRemoteFeed } from "./remote-feed.js";

const STATUS = { nextRunAt: instantOf("2027-01-01T10:00:00.000Z"), pending: "none" as const };

const client = (tokens: string[]): FeedClient => ({
  putProfile: async (token) => {
    tokens.push(token);
    return ok(STATUS);
  },
  list: async (token) => {
    tokens.push(token);
    return ok({ items: [], status: STATUS });
  },
  item: async () => ({ ok: false, error: { kind: "server", message: "Такой записи в ленте нет" } }),
  refresh: async () => ok(STATUS),
});

describe("createRemoteFeed", () => {
  it("reads the live session's token on every call", async () => {
    const tokens: string[] = [];
    let token = "first";
    const feed = createRemoteFeed(client(tokens), { current: () => ({ token }) });

    await feed.list({});
    token = "second";
    await feed.pushProfile({ version: 1, news: [], learning: [] });

    expect(tokens).toEqual(["first", "second"]);
  });

  it("says the user must sign in when there is no session", async () => {
    const feed = createRemoteFeed(client([]), { current: () => null });
    const listed = await feed.list({});
    expect(listed).toEqual({ ok: false, error: { kind: "unauthorized", message: "Нужно войти в аккаунт" } });
  });

  it("turns an auth-shaped failure into the app's own", async () => {
    const feed = createRemoteFeed(client([]), { current: () => ({ token: "t" }) });
    expect(await feed.item("x")).toEqual({
      ok: false,
      error: { kind: "server", message: "Такой записи в ленте нет" },
    });
  });
});
