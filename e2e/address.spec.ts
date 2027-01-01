import { byRole, test, type App, type Target } from "@igor-ganov/e2e-toolkit";
import { LABELS, SEEDED_TOPICS, topicButton } from "./locators.js";
import { openApp, startAccount } from "./support/account.js";
import { SIGN_IN } from "./support/requests.js";

/** Reloads the app and waits for the screen the address names, while the session comes back. */
const reload = async (app: App, landmark: Target): Promise<void> => {
  await app.reload();
  await app.expecting(...SIGN_IN).see(landmark).visible();
};

test("what is open on a screen is in its address, so a reload or Back keeps it", async ({ app }) => {
  await openApp(app);
  await startAccount(app);

  // The new-topic form is a place: a reload keeps it, Back closes it.
  await app.click(byRole("button", { name: LABELS.newTopic, exact: true }));
  await app.url(/#\/new$/);
  await reload(app, byRole("heading", { name: LABELS.newTopicHeading }));
  await app.click(byRole("button", { name: LABELS.back }));
  await app.see(byRole("heading", { name: LABELS.myTopics })).visible();

  // The merged news of every topic is a place of its own.
  await app.click(byRole("button", { name: LABELS.openFeed }));
  await app.url(/#\/news$/);
  await reload(app, byRole("heading", { name: LABELS.feedHeading }));
  await app.click(byRole("button", { name: LABELS.back }));

  await app.click(topicButton(SEEDED_TOPICS[0]));

  // An open form on a tab survives a reload, and closing it leaves the tab.
  const sourceUrl = byRole("textbox", { name: LABELS.sourceUrlField });
  await app.click(byRole("tab", { name: LABELS.sourcesTab }));
  await app.click(byRole("button", { name: LABELS.addOwnSource }));
  await app.url(/\/sources\/add$/);
  await reload(app, sourceUrl);
  await app.click(byRole("button", { name: LABELS.cancel, exact: true }));
  await app.url(/\/sources$/);
  await app.see(sourceUrl).count(0);

  const title = byRole("textbox", { name: LABELS.titleField });
  await app.click(byRole("tab", { name: LABELS.aboutTab }));
  await app.click(byRole("button", { name: LABELS.editTopic }));
  await app.url(/\/about\/edit$/);
  await reload(app, title);
  await app.expecting(...SIGN_IN).see(title).input(SEEDED_TOPICS[0]);

  // Tabs are places inside one screen: Back leaves the topic instead of walking back through them.
  await app.click(byRole("tab", { name: LABELS.skillsTab }));
  await app.click(byRole("button", { name: LABELS.back }));
  await app.see(byRole("heading", { name: LABELS.myTopics })).visible();
});
