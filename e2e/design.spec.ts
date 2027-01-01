import { beforeEach, byCss, byRole, ensure, test, within } from "@igor-ganov/e2e-toolkit";
import { LABELS, SEEDED_TOPICS, topicButton } from "./locators.js";
import { openApp, startAccount } from "./support/account.js";
import { queueJobs, runCron } from "./support/jobs.js";
import { JOBS, SIGN_IN } from "./support/requests.js";

const PENCIL = byCss("svg[data-object='pencil']");
const HAND_DRAWN = /^M[\d.]+ [\d.]+ C/;

beforeEach(async ({ app }) => {
  await app.media({ scheme: "light" });
});

test("a topic reads as ink on paper: book type, hand-drawn tab mark, a real pencil to add with", async ({ app, api }) => {
  await app.clock.install();
  await openApp(app);
  await startAccount(app);
  // Adding a topic is the same pencil as adding anything else.
  await app.see(within(byRole("button", { name: LABELS.newTopic, exact: true }), PENCIL)).visible();

  // Settings is a drawn icon in the header with a name a screen reader can say,
  // not a typed symbol floating over the list.
  await app.see(within(byRole("button", { name: LABELS.settings }), byCss("svg[data-icon='gear']"))).visible();

  await app.click(topicButton(SEEDED_TOPICS[0]));

  // Buttons are boxes drawn by hand, and a running one says so.
  const gather = byRole("button", { name: LABELS.gatherNews });
  await app.see(within(gather, byCss("svg.frame path"))).attr("d", HAND_DRAWN);
  await queueJobs(app, (expecting) => expecting.click(gather), 1);
  await app.see(byRole("button", { name: new RegExp(`^${LABELS.gathering}`) })).visible();
  await runCron(api, app);
  await app.expecting(JOBS).see(gather).visible();

  const paper = await app.run(() => {
    const body = getComputedStyle(document.body);
    return { background: body.backgroundColor, font: body.fontFamily };
  });
  ensure.equal(paper.background, "rgb(246, 244, 239)", "the paper colour");
  ensure.match(paper.font, /^"?Literata Variable"?,/, "the book type");
  // The type ships with the app: a phone offline still reads in it.
  const faces = await app.run(() => document.fonts.load('16px "Literata Variable"', "Ж").then((found) => found.length));
  ensure.above(faces, 0, "font faces of the book type");

  const selected = byRole("tab", { selected: true });
  await app.see(within(selected, byCss("svg.mark path"))).attr("d", HAND_DRAWN);

  await app.click(byRole("tab", { name: LABELS.aboutTab }));
  await app.see(within(byRole("button", { name: LABELS.addSubtopic }), PENCIL)).visible();
});

// The packaged app runs under Tauri's CSP. Tauri adds a nonce to style-src at
// build time, and a nonce makes the browser ignore 'unsafe-inline', so a
// <style> element created by script is refused on the phone.
const TAURI_STYLE_POLICY = "style-src 'self' 'unsafe-inline' 'nonce-tauri-e2e'";
const APP_DOCUMENT = /^http:\/\/localhost:\d+\/$/;

test("the design survives the packaged app's content security policy", async ({ app }) => {
  await app.network.relay(APP_DOCUMENT, {
    answer: (served) => ({
      status: served.status,
      headers: { ...served.headers, "content-security-policy": TAURI_STYLE_POLICY },
      body: served.body,
    }),
  });
  await app.visit("/");
  await app.expecting(...SIGN_IN).see(byRole("button", { name: LABELS.newAccount })).visible();

  const look = await app.run(() => ({
    background: getComputedStyle(document.body).backgroundColor,
    tap: getComputedStyle(document.documentElement).getPropertyValue("--pna-tap").trim(),
  }));
  ensure.equal(look, { background: "rgb(246, 244, 239)", tap: "44px" }, "the design under the policy");
});
