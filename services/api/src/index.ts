import { Hono, type Context } from "hono";
import { cors } from "hono/cors";
import { trimTrailingSlash } from "hono/trailing-slash";
import { accountForToken, pruneExpired } from "./db.js";
import { allowedOrigins, type Env } from "./env.js";
import { failStuckJobs, pruneJobs } from "./jobs/db.js";
import { runPending } from "./jobs/runner.js";
import { findPoster } from "@pna/agent";
import { coworkerApp } from "./coworker/route.js";
import { feedReportTool } from "./feed/report-tool.js";
import { feedApp } from "./feed/routes.js";
import { DEFAULT_FEED_EVERY_HOURS, feedHandler, queueDueFeeds } from "./feed/store.js";
import { recapReportTool } from "./recaps/report-tool.js";
import { recapsApp } from "./recaps/routes.js";
import { queueDueRecaps, queueRecap, recapHandler } from "./recaps/store.js";
import { authRoutes } from "./routes/auth.js";
import { enrollRoutes } from "./routes/enroll.js";
import { jobRoutes } from "./routes/jobs.js";
import { providerRoutes } from "./routes/provider.js";
import { stateRoutes } from "./routes/state.js";
import { suggestRoutes } from "./routes/suggest.js";

/** The daily housekeeping schedule, as written in wrangler.toml. */
const DAILY_SWEEP = "0 3 * * *";

const app = new Hono<{ Bindings: Env }>();

// A stray trailing slash is a typo, not a different resource.
app.use(trimTrailingSlash());

app.use("/auth/*", (c, next) =>
  cors({
    origin: allowedOrigins(c.env),
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    credentials: false,
    maxAge: 600,
  })(c, next),
);
app.use("/state/*", (c, next) =>
  cors({
    origin: allowedOrigins(c.env),
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "PUT", "OPTIONS"],
    credentials: false,
    maxAge: 600,
  })(c, next),
);

app.use("/jobs/*", (c, next) =>
  cors({
    origin: allowedOrigins(c.env),
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "DELETE", "OPTIONS"],
    credentials: false,
    maxAge: 600,
  })(c, next),
);
app.use("/provider-key/*", (c, next) =>
  cors({
    origin: allowedOrigins(c.env),
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "PUT", "DELETE", "OPTIONS"],
    credentials: false,
    maxAge: 600,
  })(c, next),
);

app.use("/suggest/*", (c, next) =>
  cors({
    origin: allowedOrigins(c.env),
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["POST", "OPTIONS"],
    credentials: false,
    maxAge: 600,
  })(c, next),
);

app.use("/feed/*", (c, next) =>
  cors({
    origin: allowedOrigins(c.env),
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "PUT", "OPTIONS"],
    credentials: false,
    maxAge: 600,
  })(c, next),
);

app.use("/recaps/*", (c, next) =>
  cors({
    origin: allowedOrigins(c.env),
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "OPTIONS"],
    credentials: false,
    maxAge: 600,
  })(c, next),
);

/** FD-2: hours between the runs the server orders by itself. */
const feedEveryHours = (env: Env): number => {
  const configured = Number(env.FEED_EVERY_HOURS);
  return Number.isFinite(configured) && configured > 0 ? configured : DEFAULT_FEED_EVERY_HOURS;
};

app.get("/health", (c) => c.json({ ok: true, rpId: c.env.RP_ID }));

/**
 * Digital Asset Links: what lets the Android app use passkeys bound to this
 * domain. The certificate fingerprint here must match the key the APK is
 * actually signed with — sign with a different key and Credential Manager
 * stops recognising the app.
 */
app.get("/.well-known/assetlinks.json", (c) => {
  const fingerprints = (c.env.ANDROID_CERT_FINGERPRINTS ?? "")
    .split(",")
    .map((f) => f.trim())
    .filter((f) => f.length > 0);
  const packageName = c.env.ANDROID_PACKAGE_NAME ?? "";

  if (fingerprints.length === 0 || packageName.length === 0) return c.json([]);

  return c.json([
    {
      relation: ["delegate_permission/common.handle_all_urls", "delegate_permission/common.get_login_creds"],
      target: {
        namespace: "android_app",
        package_name: packageName,
        sha256_cert_fingerprints: fingerprints,
      },
    },
  ]);
});

app.route("/auth", authRoutes);
app.route("/enroll", enrollRoutes);
app.route("/state", stateRoutes);
app.route("/jobs", jobRoutes);
app.route("/provider-key", providerRoutes);
app.route("/suggest", suggestRoutes);

/** The coworker's MCP endpoint; built per request because its keys live in the env. */
app.all("/mcp", (c) =>
  coworkerApp({
    store: c.env,
    keys: [c.env.COWORKER_KEY ?? "", c.env.COWORKER_KEY_PREVIOUS ?? ""],
    findPoster: findPoster((input, init) => fetch(input, init)),
    handlers: { feed: feedHandler(c.env, findPoster((input, init) => fetch(input, init))), recap: recapHandler(c.env) },
    extraTools: [feedReportTool(c.env), recapReportTool(c.env)],
  }).fetch(new Request(new URL("/", c.req.url), c.req.raw)),
);

/** The feed; the sub-app sees paths without the /feed prefix. */
const feedRoute = (c: Context<{ Bindings: Env }>): Response | Promise<Response> => {
  const url = new URL(c.req.url);
  url.pathname = url.pathname.replace(/^\/feed/, "") || "/";
  return feedApp({
    store: c.env,
    accountOf: async (token) => (token ? (await accountForToken(c.env, token))?.id : undefined),
    everyHours: feedEveryHours(c.env),
    // RC-2: new interests may bring topics without a recap of the past year.
    afterProfile: (accountId) => queueRecap(c.env, accountId).then(() => undefined),
  }).fetch(new Request(url, c.req.raw));
};
app.all("/feed", feedRoute);
app.all("/feed/*", feedRoute);

/** The year recaps; the sub-app sees paths without the /recaps prefix. */
const recapsRoute = (c: Context<{ Bindings: Env }>): Response | Promise<Response> => {
  const url = new URL(c.req.url);
  url.pathname = url.pathname.replace(/^\/recaps/, "") || "/";
  return recapsApp({
    store: c.env,
    accountOf: async (token) => (token ? (await accountForToken(c.env, token))?.id : undefined),
  }).fetch(new Request(url, c.req.raw));
};
app.all("/recaps", recapsRoute);
app.all("/recaps/*", recapsRoute);

app.notFound((c) => c.json({ code: "not_found", message: "Нет такого маршрута" }, 404));

export default {
  fetch: app.fetch,
  /**
   * Where generation actually runs.
   *
   * Every minute: first turn runs that died with no attempts left into a
   * failure the app can show, then pick up queued work and finish it. The sweep
   * comes first because a tick that runs out of CPU never reaches its tail —
   * placed after the work, it would never run on exactly the ticks that need
   * it. Once a day the same handler also sweeps expired rows — that part is
   * cheap but pointless to repeat sixty times an hour.
   */
  async scheduled(event: ScheduledEvent, env: Env): Promise<void> {
    await failStuckJobs(env);
    await runPending(env);
    // FD-2: once an hour, order the feed runs that are due.
    if (new Date(event.scheduledTime).getUTCMinutes() === 0) {
      await queueDueFeeds(env, feedEveryHours(env));
      // RC-2: and the next missing year recap of every account.
      await queueDueRecaps(env);
    }

    if (event.cron === DAILY_SWEEP) {
      await pruneExpired(env);
      await pruneJobs(env);
    }
  },
};
