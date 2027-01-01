import { byCss, byRole, byText, test, within, type App, type Target } from "@igor-ganov/e2e-toolkit";
import { EDITION, LABELS, SEEDED_TOPICS } from "./locators.js";
import { openApp, signUp } from "./support/account.js";
import { actAsCoworker, MARGINS } from "./support/coworker.js";
import { apart, fitsThePhone, textSize } from "./support/layout.js";
import { FEED, SIGN_IN } from "./support/requests.js";

const PHONE = { width: 390, height: 844 } as const;

interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Screens for the role reviews, only when a run asks for them. */
const shot = async (app: App, name: string): Promise<void> => {
  const dir = process.env.E2E_SHOTS_DIR;
  if (dir) await app.shot(`${dir}/${name}.png`, { full: true, scale: "css" });
};

// The spec's coworker brings one story per topic and three learning items (e2e/support/coworker.ts).
const TOTAL = SEEDED_TOPICS.length + 3;

/** Where the target settles on screen once a scroll has finished: the same box on two looks in a row. */
const restingBox = async (app: App, target: Target): Promise<Box> => {
  let last: Box | undefined;
  await app.until("the target at rest on screen", async (peek) => {
    const box = await peek.rect(target);
    const still = box !== undefined && box.y >= 0 && JSON.stringify(box) === JSON.stringify(last);
    last = box;
    return still;
  });
  return last ?? { x: 0, y: 0, width: 0, height: 0 };
};

const progress = byRole("progressbar", { name: EDITION.progressLabel });
const chips = byRole("navigation", { name: EDITION.sectionsNav });
const next = byRole("link", { name: new RegExp(`^${EDITION.nextInEdition}`) });

test("the feed reads as today's edition, with notes and explained terms, to its end", async ({ app, api }) => {
  await app.resize(PHONE.width, PHONE.height);
  await openApp(app);
  await signUp(app);
  await actAsCoworker(api, app);
  await app.reload();

  // ED-1: a masthead with the date line, the number of the edition and how much it holds.
  const loading = app.expecting(...SIGN_IN, FEED);
  await loading.see(byRole("heading", { level: 1, name: EDITION.masthead })).visible();
  await app.see(byText(EDITION.number(1), { exact: true })).visible();
  await app.see(byText(EDITION.count(TOTAL), { exact: true })).visible();
  await app.see(progress).attr("aria-valuetext", EDITION.progress(0, TOTAL));

  // ED-2: the coworker's pick leads, with its handwritten note (NT-4).
  const lead = byRole("region", { name: EDITION.leadRegion });
  const LEAD_TITLE = await app.read(within(lead, byRole("link", { name: EDITION.anyNews })));
  await app.see(within(lead, byText(MARGINS.note))).visible();

  // ED-3…ED-6: sections, the lesson, the brief and the end.
  await app.see(byRole("heading", { level: 2, name: EDITION.techSection })).visible();
  await app.see(byRole("heading", { level: 2, name: EDITION.lesson })).visible();
  await app.see(within(byRole("region", { name: EDITION.lesson }), byText(EDITION.lessonStep))).visible();
  await app.see(byRole("heading", { level: 2, name: EDITION.brief })).attached();
  await app.see(byRole("heading", { level: 2, name: EDITION.end })).attached();
  await shot(app, "edition-top");

  // VD-5: at twice the text size the edition still fits, and the header's actions never cover its progress line.
  await textSize(app, "200%");
  await fitsThePhone(app, "the edition at 200 % text");
  await apart(app, "the header's actions clear of the progress line", byText(EDITION.progressText), byRole("button", { name: LABELS.recapsLink }));
  await textSize(app, "");

  // ED-10: a chip takes the reader to its section and says it is current.
  await app.click(within(chips, byRole("button", { name: EDITION.briefChip, exact: true })));
  await app.see(byRole("heading", { level: 2, name: EDITION.brief })).focused();
  await app.see(within(chips, byRole("button", { name: EDITION.briefChip, exact: true }))).attr("aria-current", "true");
  // MO-1: the masthead has scrolled away, so the header carries the small title.
  await app.see(byCss("pna-edition header")).attr("data-condensed");

  // Open the lead by a tap on its text, not its headline: the whole story is the link, pressed or not.
  await app.click(within(chips, byRole("button", { name: EDITION.leadChip, exact: true })));
  // A finger lands on the text, under the headline's link: a press there must still open the story.
  const gist = within(lead, byText(MARGINS.gistStart));
  const box = await restingBox(app, gist);
  await app.pointer.click(box.x + 8, box.y + box.height / 2);
  await app.url(/#\/f\/[^/]+$/);
  await app.see(byRole("heading", { level: 1, name: LEAD_TITLE })).visible();
  await app.see(byText(MARGINS.note)).visible();
  // A reload on the article still knows its place in the edition.
  await app.expecting(...SIGN_IN, FEED).reload();
  await app.see(next).named(EDITION.nextOf(2, TOTAL));

  // NT-5: the term opens an explainer sheet; Escape closes it and the focus returns to the term.
  const term = byRole("button", { name: MARGINS.term, exact: true });
  await app.click(term);
  const sheet = byRole("dialog", { name: MARGINS.term });
  await app.see(sheet).visible();
  await app.url(/#\/f\/[^/]+\/t\/0$/);
  await app.see(within(sheet, byText(MARGINS.explanation))).visible();
  await shot(app, "term-sheet");
  await app.key("Escape");
  await app.see(sheet).count(0);
  await app.url(/#\/f\/[^/]+$/);
  await app.see(term).focused();
  // The same sheet closes with its own button too.
  await app.click(term);
  await app.click(within(sheet, byRole("button", { name: EDITION.understood })));
  await app.see(sheet).count(0);
  await app.see(term).focused();
  // Android's Back closes the sheet and keeps the reader on the article.
  await app.click(term);
  await app.see(sheet).visible();
  await app.back();
  await app.see(sheet).count(0);
  await app.url(/#\/f\/[^/]+$/);
  await app.see(byRole("heading", { level: 1, name: LEAD_TITLE })).visible();

  // ED-12: the next-in-edition link walks the whole edition in reading order.
  for (let k = 2; k <= TOTAL; k += 1) {
    await app.see(next).named(EDITION.nextOf(k, TOTAL));
    const title = await app.read(within(next, byCss(".what")));
    await app.click(next);
    await app.see(byRole("heading", { level: 1, name: title, exact: true })).visible();
  }
  await app.click(byRole("link", { name: EDITION.toEnd }));

  // ED-6, ED-8, MO-5: back at the end of the edition, everything read, the end marked done.
  await app.url(/#\/at\/end$/);
  await app.see(byRole("heading", { level: 2, name: EDITION.end })).inViewport();
  await app.see(progress).attr("aria-valuetext", EDITION.allRead);
  await app.see(byCss("pna-edition .end")).attr("data-done");
  await shot(app, "edition-end");

  // ED-11: a filter shows the plain list, as before.
  await app.see(byRole("heading", { level: 1, name: EDITION.masthead })).visible();
  await app.click(byRole("button", { name: LABELS.learningKind, exact: true }));
  await app.url(/#\/feed\/learning\/all\/all$/);
  await app.see(byRole("heading", { level: 1, name: EDITION.masthead })).count(0);
});
