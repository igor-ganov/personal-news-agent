import { ensure, type Api, type App } from "@igor-ganov/e2e-toolkit";
import { JOB_SUBMITTED, JOBS } from "./requests.js";

const CRON = `http://127.0.0.1:${process.env.E2E_API_PORT ?? "18787"}/__scheduled?cron=*+*+*+*+*`;

/** How long the app waits between two looks at its jobs while one runs (`startJobPolling`). */
const ACTIVE_POLL_MS = 5_000;
/** A moment just ahead of the page's clock, so pausing never jumps back in time. */
const PAUSE_AHEAD_MS = 250;

const submitted = (app: App): number =>
  app.network.requests(JOBS).filter((asked) => asked.method === "POST" && asked.url.endsWith("/jobs")).length;

/**
 * Presses a button that queues `count` generation jobs and waits until the
 * server has accepted every one. The app marks the work busy before the
 * request lands, so the busy state alone would let a cron tick run first.
 */
export const queueJobs = async (app: App, press: (app: App) => Promise<void>, count: number): Promise<void> => {
  const before = submitted(app);
  const first = await app.network.answer(JOB_SUBMITTED, () => press(app.expecting(JOBS)));
  ensure.equal(first.status, 202, "the server accepted the job");
  await app.expecting(JOBS).until(`${count} job(s) accepted`, async () => submitted(app) - before >= count);
};

/**
 * Fires the Worker's cron now — the minute tick that picks up queued
 * generation — and lets the app's next look at its jobs come due, as a person
 * waiting on the screen would. The page clock (`app.clock.install()` before
 * the app opens) is held between two looks while the cron runs, so no look
 * can start before the cron and answer with what it had not done yet.
 */
export const runCron = async (api: Api, app: App): Promise<void> => {
  const now = await app.run(() => Date.now());
  await app.clock.pauseAt(now + PAUSE_AHEAD_MS);
  await app.expecting(JOBS).until("the app is between two looks at its jobs", async () => true);
  const answer = await api.get(CRON);
  ensure.atLeast(answer.status, 200, "the cron ran");
  ensure.below(answer.status, 300, "the cron ran");
  await app.clock.forward(ACTIVE_POLL_MS);
  await app.clock.resume();
};
