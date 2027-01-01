import { byRole, byText, first, test, withText } from "@igor-ganov/e2e-toolkit";
import { LABELS, MOCK, SEEDED_TOPICS, topicButton } from "./locators.js";
import { openApp, startAccount } from "./support/account.js";
import { SUGGEST } from "./support/requests.js";

const textbox = (name: string) => byRole("textbox", { name, exact: true });

test("a typed name brings proposed settings, and what the user wrote stays theirs", async ({ app }) => {
  await openApp(app);
  // The app is called the same in every language.
  // The title is never shown on the page, so it is read rather than seen.
  await app.until(`the document is titled ${LABELS.appName}`, async () => (await app.run(() => document.title)) === LABELS.appName);
  await app.see(byRole("heading", { name: LABELS.appName, level: 1 })).visible();
  await startAccount(app);
  await app.see(topicButton(SEEDED_TOPICS[0])).visible();

  // A new topic: the name is typed, and leaving the field proposes the rest.
  await app.click(byRole("button", { name: LABELS.newTopic, exact: true }));
  const title = textbox(LABELS.titleField);
  await app.fill(title, "Rust async");
  await app.expecting(SUGGEST).key("Tab");
  await app.see(withText(byRole("status"), LABELS.setupReady)).visible();
  const brief = textbox(LABELS.briefField);
  await app.see(brief).input(/«Rust async»/);
  // Level, sections and exclusions are folded; the proposal fills them all the same.
  await app.click(byText(LABELS.tuning));
  await app.see(first(textbox(LABELS.focusField))).input(MOCK.releasesFocus("Rust async"));
  await app.see(byRole("button", { name: LABELS.advancedLevel })).attr("aria-pressed", "true");

  // The description is rewritten by hand; a new name refreshes only what was proposed.
  await app.fill(brief, "Only my own words");
  await app.fill(title, "Rust embedded");
  await app.expecting(SUGGEST).key("Tab");
  await app.see(first(textbox(LABELS.focusField))).input(MOCK.releasesFocus("Rust embedded"));
  await app.see(brief).input("Only my own words");

  await app.click(byRole("button", { name: LABELS.create, exact: true }));
  await app.see(byRole("heading", { name: "Rust embedded" })).visible();

  // A skill: the goal is typed, and leaving the field proposes the time budget.
  await app.click(byRole("tab", { name: LABELS.skillsTab }));
  await app.click(byRole("button", { name: LABELS.newProgram }));
  const goal = textbox(LABELS.goalField);
  await app.fill(goal, "Write drivers without unsafe");
  await app.expecting(SUGGEST).key("Tab");
  await app.see(withText(byRole("status"), MOCK.sixWeeks)).visible();
  await app.click(byText(LABELS.paceDetails, { exact: true }));
  await app.see(byRole("slider", { name: LABELS.weeksSlider })).input("6");
  await app.see(byRole("slider", { name: LABELS.sessionsSlider })).input("2");
  await app.see(byRole("slider", { name: LABELS.minutesSlider })).input("60");
});
