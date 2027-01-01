import { byCss, byRole, byText, test, within, withText } from "@igor-ganov/e2e-toolkit";
import { ideaButton, LABELS, MOCK, SEEDED_TOPICS, topicButton } from "./locators.js";
import { openApp, startAccount } from "./support/account.js";
import { runCron } from "./support/jobs.js";
import { JOBS, SUGGEST } from "./support/requests.js";

test("a subtopic and a skill start from picked ideas, and a queued search says what it is doing", async ({ app, api }) => {
  await app.clock.install();
  await openApp(app);
  // A browser with no key reports the prompt as dismissed rather than empty, so
  // the account is started the way a person would start it here.
  await startAccount(app);
  const parent = SEEDED_TOPICS[0];
  await app.click(topicButton(parent));

  // A subtopic: ask for ideas, ask for ten more, pick one, then make it yours.
  await app.click(byRole("tab", { name: LABELS.aboutTab }));
  await app.click(byRole("button", { name: LABELS.addSubtopic }));
  await app.expecting(SUGGEST).click(byRole("button", { name: LABELS.askIdeas }));
  const subtopics = within(byRole("list", { name: LABELS.subtopicIdeas }), byRole("listitem"));
  // Three at a time: a small choice, with more a tap away.
  await app.see(subtopics).count(3);
  // The first answer holds more than three, so the next three are already on the device.
  await app.click(byRole("button", { name: LABELS.moreIdeas }));
  await app.see(subtopics).count(6);

  const idea = MOCK.subtopicIdea(3, parent);
  await app.click(ideaButton(LABELS.subtopicIdeas, idea));
  const title = byRole("textbox", { name: LABELS.titleField });
  await app.see(title).input(idea);
  await app.fill(title, MOCK.ownSubtopic);
  await app.click(byRole("button", { name: LABELS.create, exact: true }));
  await app.see(byRole("heading", { name: MOCK.ownSubtopic })).visible();

  // The new subtopic has no sources, so the app asks the server for them at
  // once; until the cron picks the job up, the status says it is queued.
  const queued = withText(byRole("status"), LABELS.queued);
  await app.click(byRole("tab", { name: LABELS.sourcesTab }));
  await app.expecting(JOBS).see(queued).visible();
  await runCron(api, app);
  // The idea's focus areas became the subtopic's, and the search found a source for each.
  await app.expecting(JOBS).see(byText(MOCK.focusDigest)).visible();
  await app.see(queued).count(0);

  // A skill: the picked idea becomes the goal, still editable before the plan is asked for.
  await app.click(byRole("tab", { name: LABELS.skillsTab }));
  await app.click(byRole("button", { name: LABELS.newProgram }));
  await app.expecting(SUGGEST).click(byRole("button", { name: LABELS.askIdeas }));
  await app.click(ideaButton(LABELS.skillIdeas, MOCK.skillIdea(1, MOCK.ownSubtopic)));
  await app
    .see(within(byCss("pna-program-wizard"), byRole("textbox")))
    .input(new RegExp(`^${MOCK.skillIdea(1, MOCK.ownSubtopic)}: `));
});
