import { byRole, byText, ensure, first, test, within, withText, type App } from "@igor-ganov/e2e-toolkit";
import { LABELS, RECAPS_TEXT, SEEDED_TOPICS } from "./locators.js";
import { openApp, signUp } from "./support/account.js";
import { writeRecaps } from "./support/recaps.js";
import { FEED, RECAPS, SIGN_IN } from "./support/requests.js";

/** Phone width first (RA-4): the whole journey runs at 390 px. */
const PHONE = { width: 390, height: 844 } as const;

/** Screens for the role reviews, only when a run asks for them. */
const shot = async (app: App, name: string): Promise<void> => {
  const dir = process.env.E2E_SHOTS_DIR;
  if (dir) await app.shot(`${dir}/${name}.png`, { full: true, scale: "css" });
};

const status = (text: string | RegExp) => withText(byRole("status"), text);
const recapHeading = byRole("heading", { level: 1, name: RECAPS_TEXT.heading });

test("a separate section recaps the past year of every topic, written by the coworker", async ({ app, api }) => {
  await app.resize(PHONE.width, PHONE.height);
  await openApp(app);
  await signUp(app);

  // The home screen offers the section next to the topics button.
  const loading = app.expecting(...SIGN_IN, FEED, RECAPS);
  await loading.click(byRole("button", { name: LABELS.recapsLink, exact: true }));
  await app.url(/#\/recaps$/);
  await app.see(recapHeading).visible();
  await app.see(recapHeading).focused();

  // Every topic is listed and still being written; the wording says who will write it and when.
  await loading.see(status(RECAPS_TEXT.ready(0, SEEDED_TOPICS.length))).visible();
  await app.see(byText(LABELS.recapQueued, { exact: true })).count(SEEDED_TOPICS.length);
  // Said once for the whole list, not on every row.
  await app.see(byText(LABELS.queued, { exact: true })).count(1);
  for (const topic of SEEDED_TOPICS) await app.see(byText(topic, { exact: true })).visible();
  await shot(app, "01-recaps-writing");

  // The coworker comes round and writes the first topic's recap.
  await writeRecaps(api, app, 1);
  await app.reload();
  const listed = app.expecting(...SIGN_IN, RECAPS);
  await listed.see(status(RECAPS_TEXT.ready(1, SEEDED_TOPICS.length))).visible();
  // The first topic of the list (the app's own topic order) is the one written first.
  const card = first(byRole("link", { name: RECAPS_TEXT.anyTitle }));
  await app.see(card).visible();
  await app.see(byText(LABELS.recapQueued, { exact: true })).count(SEEDED_TOPICS.length - 1);
  const [written = ""] = await app.peek.texts(card);
  const topic = SEEDED_TOPICS.find((one) => written.includes(RECAPS_TEXT.title(one)));
  ensure.differ(topic, undefined, "the written recap's topic");
  await shot(app, "02-recaps-one-ready");

  // The recap opens in the reader with its months and sources, at its own address.
  await listed.click(card);
  await app.url(/#\/recaps\/[^/]+\/\d{4}$/);
  const title = byRole("heading", { level: 1, name: RECAPS_TEXT.title(topic ?? "") });
  await app.see(title).visible();
  await app.see(title).focused();
  await app.see(byText(`${LABELS.recapKind}${topic ?? ""}`, { exact: true })).visible();
  await app.see(within(byRole("region", { name: LABELS.recapTimeline }), byRole("listitem"))).count(2);
  await app.see(within(byRole("region", { name: LABELS.recapSources }), byRole("link"))).count(5);
  ensure.equal((await app.peek.texts(byRole("heading", { level: 1 }))).length, 1, "one h1 on the recap screen");
  await shot(app, "03-recap-open");

  // A reload keeps the recap; Back returns to the list, then to the feed.
  await app.reload();
  await app.expecting(...SIGN_IN, RECAPS).see(title).visible();
  await app.click(byRole("button", { name: LABELS.back }));
  await app.url(/#\/recaps$/);
  await app.see(card).visible();
  await app.click(byRole("button", { name: LABELS.back }));
  // The journey began on a bare visit, so Back lands on it: the home, with or without its hash.
  await app.url(/:\d+\/(#\/)?$/);
  await app.see(byRole("heading", { name: LABELS.homeHeading, exact: true })).visible();
  await shot(app, "04-home-entry");
  // The bar must still hold both entries and the gear on the narrowest phones.
  await app.resize(320, 700);
  await app.see(byRole("button", { name: LABELS.recapsLink, exact: true })).inViewport(1);
  await app.see(byRole("button", { name: LABELS.settings })).inViewport(1);
  await shot(app, "05-home-320");
});
