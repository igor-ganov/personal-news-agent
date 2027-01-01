import { feedProfileSchema } from "@pna/agent";
import { FEED_KINDS, instantOf, type FeedKind, type Instant } from "@pna/core";
import { Hono } from "hono";
import type { JobStore } from "../jobs/db.js";
import { feedStatus, findFeedItem, listFeed, queueFeed, saveProfile } from "./store.js";

export interface FeedRouteDeps {
  readonly store: JobStore;
  /** The signed-in account behind a bearer token, if any. */
  readonly accountOf: (token: string) => Promise<string | undefined>;
  readonly everyHours: number;
  /** Other work that follows from new interests (the year recaps); its failure never refuses the profile. */
  readonly afterProfile?: (accountId: string) => Promise<void>;
}

const bearer = (header: string | undefined): string => (header?.startsWith("Bearer ") ? header.slice(7) : "");

const kindOf = (raw: string | undefined): FeedKind | undefined => FEED_KINDS.find((kind) => kind === raw);

const instantParam = (raw: string | undefined): Instant | undefined =>
  raw && !Number.isNaN(Date.parse(raw)) ? instantOf(raw) : undefined;

type Env = { Variables: { accountId: string } };

/** FD-1, FD-2, FD-5, FD-8: the app's side of the feed. */
export const feedApp = (deps: FeedRouteDeps): Hono<Env> => {
  const app = new Hono<Env>();

  app.use("*", async (c, next) => {
    const accountId = await deps.accountOf(bearer(c.req.header("Authorization")));
    if (!accountId) return c.json({ code: "unauthorized", message: "Нужно войти" }, 401);
    c.set("accountId", accountId);
    return next();
  });

  app.put("/profile", async (c) => {
    const parsed = feedProfileSchema.safeParse(await c.req.json().catch(() => undefined));
    if (!parsed.success) return c.json({ code: "bad_request", message: "Профиль ленты не читается" }, 400);
    await saveProfile(deps.store, c.get("accountId"), parsed.data);
    // A first profile should not wait for the hourly tick to get a feed.
    await queueFeed(deps.store, c.get("accountId"), { force: false, everyHours: deps.everyHours });
    await deps.afterProfile?.(c.get("accountId")).catch(() => undefined);
    return c.json({ status: await feedStatus(deps.store, c.get("accountId"), deps.everyHours) });
  });

  app.post("/refresh", async (c) => {
    await queueFeed(deps.store, c.get("accountId"), { force: true, everyHours: deps.everyHours });
    return c.json({ status: await feedStatus(deps.store, c.get("accountId"), deps.everyHours) }, 202);
  });

  app.get("/", async (c) => {
    const kind = kindOf(c.req.query("kind"));
    const topic = c.req.query("topic");
    const since = instantParam(c.req.query("since"));
    const before = instantParam(c.req.query("before"));
    const items = await listFeed(deps.store, c.get("accountId"), {
      ...(kind ? { kind } : {}),
      ...(topic ? { topic } : {}),
      ...(since ? { since } : {}),
      ...(before ? { before } : {}),
    });
    return c.json({ items, status: await feedStatus(deps.store, c.get("accountId"), deps.everyHours) });
  });

  app.get("/:id", async (c) => {
    const item = await findFeedItem(deps.store, c.get("accountId"), c.req.param("id"));
    return item ? c.json({ item }) : c.json({ code: "not_found", message: "Такой записи в ленте нет" }, 404);
  });

  return app;
};
