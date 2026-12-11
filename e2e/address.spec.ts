import { expect, test, type Page } from "@playwright/test";
import { LABELS, SEEDED_TOPICS } from "./locators.js";

const withAuthenticator = async (page: Page): Promise<void> => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
};

/** Reloads the app and waits for the screen the address names, not for the network. */
const reload = async (page: Page, landmark: ReturnType<Page["getByRole"]>): Promise<void> => {
  await page.reload();
  await expect(landmark).toBeVisible();
};

test("what is open on a screen is in its address, so a reload or Back keeps it", async ({ page }) => {
  await withAuthenticator(page);
  await page.goto("/");
  await page.getByRole("button", { name: LABELS.newAccount }).click();

  // The new-topic form is a place: a reload keeps it, Back closes it.
  await page.getByRole("button", { name: LABELS.newTopic, exact: true }).click();
  await expect(page).toHaveURL(/#\/new$/);
  await reload(page, page.getByRole("heading", { name: LABELS.newTopicHeading }));
  await page.getByRole("button", { name: LABELS.back }).click();
  await expect(page.getByRole("heading", { name: LABELS.myTopics })).toBeVisible();

  // The common feed is a place of its own.
  await page.getByRole("button", { name: LABELS.openFeed }).click();
  await expect(page).toHaveURL(/#\/feed$/);
  await reload(page, page.getByRole("heading", { name: LABELS.feedHeading }));
  await page.getByRole("button", { name: LABELS.back }).click();

  await page.getByRole("button", { name: new RegExp(`^${SEEDED_TOPICS[0]}`) }).click();

  // An open form on a tab survives a reload, and closing it leaves the tab.
  await page.getByRole("tab", { name: LABELS.sourcesTab }).click();
  await page.getByRole("button", { name: LABELS.addOwnSource }).click();
  await expect(page).toHaveURL(/\/sources\/add$/);
  await reload(page, page.getByRole("textbox", { name: LABELS.sourceUrlField }));
  await page.getByRole("button", { name: LABELS.cancel, exact: true }).click();
  await expect(page).toHaveURL(/\/sources$/);
  await expect(page.getByRole("textbox", { name: LABELS.sourceUrlField })).toHaveCount(0);

  await page.getByRole("tab", { name: LABELS.aboutTab }).click();
  await page.getByRole("button", { name: LABELS.editTopic }).click();
  await expect(page).toHaveURL(/\/about\/edit$/);
  await reload(page, page.getByRole("textbox", { name: LABELS.titleField }));
  await expect(page.getByRole("textbox", { name: LABELS.titleField })).toHaveValue(SEEDED_TOPICS[0]);

  // Tabs are places inside one screen: Back leaves the topic instead of walking back through them.
  await page.getByRole("tab", { name: LABELS.skillsTab }).click();
  await page.getByRole("button", { name: LABELS.back }).click();
  await expect(page.getByRole("heading", { name: LABELS.myTopics })).toBeVisible();
});
