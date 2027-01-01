import { Hono } from "hono";
import type { JobStore } from "../jobs/db.js";
import { findRecap, listRecaps, queueRecap } from "./store.js";

export interface RecapRouteDeps {
  readonly store: JobStore;
  /** The signed-in account behind a bearer token, if any. */
  readonly accountOf: (token: string) => Promise<string | undefined>;
}

const bearer = (header: string | undefined): string => (header?.startsWith("Bearer ") ? header.slice(7) : "");

type Env = { Variables: { accountId: string } };

/** RC-8: the app's side of the year recaps. */
export const recapsApp = (deps: RecapRouteDeps): Hono<Env> => {
  const app = new Hono<Env>();

  app.use("*", async (c, next) => {
    const accountId = await deps.accountOf(bearer(c.req.header("Authorization")));
    if (!accountId) return c.json({ code: "unauthorized", message: "Нужно войти" }, 401);
    c.set("accountId", accountId);
    return next();
  });

  app.get("/", async (c) => c.json(await listRecaps(deps.store, c.get("accountId"))));

  app.post("/refresh", async (c) => {
    await queueRecap(deps.store, c.get("accountId"));
    return c.json(await listRecaps(deps.store, c.get("accountId")), 202);
  });

  app.get("/:id", async (c) => {
    const recap = await findRecap(deps.store, c.get("accountId"), c.req.param("id"));
    return recap ? c.json({ recap }) : c.json({ code: "not_found", message: "Таких итогов нет" }, 404);
  });

  return app;
};
