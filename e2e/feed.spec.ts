import { byLabel, byRole, byText, first, test, withText, type App } from "@igor-ganov/e2e-toolkit";
import { LABELS, NEWS_CARDS, SEEDED_TOPICS } from "./locators.js";
import { openApp, startAccount } from "./support/account.js";
import { queueJobs, runCron } from "./support/jobs.js";
import { JOBS, SIGN_IN } from "./support/requests.js";

/** A `datetime-local` value two days back from the browser's own clock, in its own zone. */
const twoDaysBack = (app: App): Promise<string> =>
  app.run(() => {
    const at = new Date(Date.now() - 2 * 86_400_000);
    const pad = (n: number): string => String(n).padStart(2, "0");
    return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}T${pad(at.getHours())}:${pad(at.getMinutes())}`;
  });

test("the common feed gathers every topic since a moment and merges them into one list", async ({ app, api }) => {
  await app.clock.install();
  await openApp(app);
  await startAccount(app);

  await app.click(byRole("button", { name: LABELS.openFeed }));
  await app.url(/#\/news$/);
  await app.see(byRole("heading", { name: LABELS.feedHeading })).visible();

  // The moment is filled in by itself, and can be moved by hand for this one request.
  const since = byLabel(LABELS.sinceField);
  await app.see(since).not.input("");
  const picked = await twoDaysBack(app);
  await app.fill(since, picked);
  await app.see(byText(LABELS.sinceManual)).visible();

  await queueJobs(app, (expecting) => expecting.click(byRole("button", { name: LABELS.gatherFeed })), SEEDED_TOPICS.length);
  await runCron(api, app);

  // One list, every topic in it, each card naming its topic.
  for (const topic of SEEDED_TOPICS) {
    await app.expecting(JOBS).see(first(withText(NEWS_CARDS, topic))).visible();
  }

  // The next feed starts where this one ended: the field moved on by itself.
  await app.see(byText(LABELS.sinceManual)).count(0);
  await app.see(since).not.input(picked);

  // A reload keeps the feed; an article opened from it comes back to it.
  await app.reload();
  await app.expecting(...SIGN_IN).see(first(NEWS_CARDS)).visible();
  await app.click(first(NEWS_CARDS));
  await app.url(/#\/a\//);
  await app.click(byRole("button", { name: LABELS.back }));
  await app.url(/#\/news$/);

  // Each topic says what its last gathering holds.
  await app.click(byRole("button", { name: LABELS.back }));
  await app.see(byRole("button", { name: new RegExp(`^${SEEDED_TOPICS[0]}.*${LABELS.twoNews}`) })).visible();
});
