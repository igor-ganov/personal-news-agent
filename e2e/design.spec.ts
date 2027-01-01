import { beforeEach, byCss, byRole, ensure, test, within } from "@igor-ganov/e2e-toolkit";
import { HOME_HEADING, LABELS, SEEDED_TOPICS, topicButton } from "./locators.js";
import { openApp, signUp, startAccount } from "./support/account.js";
import { fitsThePhone, textSize } from "./support/layout.js";
import { queueJobs, runCron } from "./support/jobs.js";
import { JOBS, SIGN_IN } from "./support/requests.js";

const PENCIL = byCss("svg[data-object='pencil']");
const INK = "rgb(29, 28, 26)";
const PAPER = "rgb(247, 245, 240)";
const TAB_INDICATOR = byCss("pna-tabs .indicator");

beforeEach(async ({ app }) => {
  await app.media({ scheme: "light" });
});

test("a topic reads as a broadsheet: ink on paper, headline face, a solid main action, one sliding tab rule, a real pencil to add with", async ({ app, api }) => {
  await app.clock.install();
  await openApp(app);
  await startAccount(app);
  // Adding a topic is the same pencil as adding anything else.
  await app.see(within(byRole("button", { name: LABELS.newTopic, exact: true }), PENCIL)).visible();

  // Settings is a drawn icon in the header with a name a screen reader can say,
  // not a typed symbol floating over the list.
  await app.see(within(byRole("button", { name: LABELS.settings }), byCss("svg[data-icon='gear']"))).visible();

  await app.click(topicButton(SEEDED_TOPICS[0]));

  // The main action is a solid ink block, not a box drawn by hand, and a running one says so.
  const gather = byRole("button", { name: LABELS.gatherNews });
  await app.see(gather).css("background-color", INK);
  await app.see(within(gather, byCss("svg.frame"))).not.attached();
  await queueJobs(app, (expecting) => expecting.click(gather), 1);
  await app.see(byRole("button", { name: new RegExp(`^${LABELS.gathering}`) })).visible();
  await runCron(api, app);
  await app.expecting(JOBS).see(gather).visible();

  const paper = await app.run(() => {
    const body = getComputedStyle(document.body);
    return { background: body.backgroundColor, font: body.fontFamily };
  });
  ensure.equal(paper.background, PAPER, "the paper colour");
  ensure.match(paper.font, /^"?Literata Variable"?,/, "the book type");
  // The type ships with the app: a phone offline still reads in it.
  const faces = await app.run(() => document.fonts.load('16px "Literata Variable"', "Ж").then((found) => found.length));
  ensure.above(faces, 0, "font faces of the book type");
  // Headlines are set in the condensed cut (wdth 62.5 %) of the headline face, shipped with the app as well.
  // The font shorthand takes the width only as a keyword: 62.5 % is `extra-condensed`.
  const headlines = await app.run(() =>
    document.fonts.load('800 extra-condensed 20px "Noto Serif Variable"', "Ж").then((found) => found.length),
  );
  ensure.above(headlines, 0, "font faces of the headline type");

  // One straight ink rule marks the current tab and follows the tab the reader picks.
  await app.see(TAB_INDICATOR).attr("data-tab", "news");
  await app.see(TAB_INDICATOR).css("background-color", INK);

  await app.click(byRole("tab", { name: LABELS.aboutTab }));
  await app.see(TAB_INDICATOR).attr("data-tab", "about");
  await app.see(within(byRole("button", { name: LABELS.addSubtopic }), PENCIL)).visible();
});

test("text at twice the size still fits a phone: nothing scrolls sideways, no heading is cut off", async ({ app }) => {
  await app.resize(390, 844);
  await openApp(app);
  await signUp(app);
  await textSize(app, "200%");
  await app.see(HOME_HEADING).visible();
  await fitsThePhone(app, "the home at 200 % text");

  // The model choices are the longest chips of the app.
  await app.click(byRole("button", { name: LABELS.settings }));
  await app.see(byRole("heading", { level: 1, name: LABELS.settings })).visible();
  await fitsThePhone(app, "the settings at 200 % text");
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
  ensure.equal(look, { background: PAPER, tap: "44px" }, "the design under the policy");
});
