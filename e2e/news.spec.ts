import { expect, test, type Page } from "@playwright/test";
import { LABELS, SEEDED_TOPICS } from "./locators.js";
import { queueJobs, runCron } from "./support/jobs.js";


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

test("the news is a feed of cards, and a card opens an article worth reading", async ({ page }) => {
  await withAuthenticator(page);
  await page.goto("/");
  await page.getByRole("button", { name: LABELS.newAccount }).click();
  await queueJobs(page, () => page.getByRole("button", { name: LABELS.collectToday }).click(), SEEDED_TOPICS.length);
  await runCron(page);
  await page.getByRole("button", { name: new RegExp(`^${SEEDED_TOPICS[0]}.*За день:`) }).click();

  // Every item is a card with a picture: a real poster, or a drawn stand-in.
  const cards = page.getByRole("link", { name: new RegExp(LABELS.mockItem) });
  await expect(cards.first()).toBeVisible();
  const poster = cards.first().locator("ui-poster img");
  await expect(poster).toHaveJSProperty("complete", true);
  expect(await poster.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(cards.nth(1).locator("ui-poster .placeholder")).toBeVisible();

  const title = (await cards.first().locator(".title").textContent()) ?? "";
  await cards.first().click();

  // The article is broken up for reading: the title, a subheading, the number that matters.
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: LABELS.mockHeading })).toBeVisible();
  await expect(page.getByText(LABELS.mockFigure, { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(LABELS.openSource) })).toHaveAttribute("target", "_blank");

  await page.getByRole("button", { name: LABELS.back }).click();
  await expect(cards.first()).toBeVisible();
});
