import { err, feedProfile, type FeedItem, type FeedProfile, type FeedStatus, type Result } from "@pna/core";
import type { AppContext } from "../container.js";
import { appError, type AppError } from "../errors.js";
import type { FeedGateway, FeedPage, FeedQuery } from "../ports/feed.js";

/** User-facing copy: the UI speaks Russian by design. */
const NO_FEED: AppError = appError("offline", "Лента приходит с сервера — войдите в аккаунт");

const byId = <T extends { readonly id: string }>(topics: readonly T[]): readonly T[] =>
  [...topics].sort((a, b) => a.id.localeCompare(b.id));

/** The same interests give the same key, whatever order the topics came in. */
const keyOf = (accountId: string, profile: FeedProfile): string =>
  JSON.stringify([accountId, byId(profile.news), byId(profile.learning)]);

/** What each running gateway last delivered; a new gateway (a new app start) sends once more. */
const delivered = new WeakMap<FeedGateway, string>();

type ProfileListener = (status: FeedStatus) => void;

/** Who wants to hear that the server took new interests; per gateway, like `delivered`. */
const listeners = new WeakMap<FeedGateway, ReadonlySet<ProfileListener>>();

/**
 * Calls `listener` with the server's feed status each time a changed profile
 * was delivered — the moment a feed on screen should look again, since the
 * server may have just ordered a run. Returns the way to stop listening.
 */
export const watchFeedProfile = (ctx: AppContext, listener: ProfileListener): (() => void) => {
  const gateway = ctx.deps.feed;
  if (!gateway) return () => undefined;
  listeners.set(gateway, new Set([...(listeners.get(gateway) ?? []), listener]));
  return () => listeners.set(gateway, new Set([...(listeners.get(gateway) ?? [])].filter((one) => one !== listener)));
};

export type ProfilePush = "pushed" | "unchanged" | "skipped" | string;

/**
 * FD-1: hands the server the feed profile built from the topic tree, but only
 * when it differs from the one this app last delivered for this account. A
 * failed push is not remembered, so the next sync tries again.
 */
export const pushFeedProfile = async (ctx: AppContext): Promise<ProfilePush> => {
  const gateway = ctx.deps.feed;
  const session = ctx.deps.account?.current();
  if (!gateway || !session) return "skipped";

  const profile = feedProfile(ctx.store.getState().topics);
  const key = keyOf(session.account.id, profile);
  if (delivered.get(gateway) === key) return "unchanged";

  const pushed = await gateway.pushProfile(profile);
  if (!pushed.ok) return pushed.error.message;
  delivered.set(gateway, key);
  for (const listener of listeners.get(gateway) ?? []) listener(pushed.value);
  return "pushed";
};

const withFeed = <T>(
  ctx: AppContext,
  call: (gateway: FeedGateway) => Promise<Result<T, AppError>>,
): Promise<Result<T, AppError>> => (ctx.deps.feed ? call(ctx.deps.feed) : Promise.resolve(err(NO_FEED)));

export const loadFeed = (ctx: AppContext, query: FeedQuery): Promise<Result<FeedPage, AppError>> =>
  withFeed(ctx, (gateway) => gateway.list(query));

export const loadFeedItem = (ctx: AppContext, id: string): Promise<Result<FeedItem, AppError>> =>
  withFeed(ctx, (gateway) => gateway.item(id));

/** FD-2: orders a run at once; the server keeps it to one at a time. */
export const refreshFeed = (ctx: AppContext): Promise<Result<FeedStatus, AppError>> =>
  withFeed(ctx, (gateway) => gateway.refresh());
