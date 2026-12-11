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

/** A `datetime-local` value two days back from the browser's own clock, in its own zone. */
const twoDaysBack = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const at = new Date(Date.now() - 2 * 86_400_000);
    const pad = (n: number): string => String(n).padStart(2, "0");
    return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}T${pad(at.getHours())}:${pad(at.getMinutes())}`;
  });

test("the common feed gathers every topic since a moment and merges them into one list", async ({ page }) => {
  await withAuthenticator(page);
  await page.goto("/");
  await page.getByRole("button", { name: LABELS.newAccount }).click();

  await page.getByRole("button", { name: LABELS.openFeed }).click();
  await expect(page).toHaveURL(/#\/feed$/);
  await expect(page.getByRole("heading", { name: LABELS.feedHeading })).toBeVisible();

  // The moment is filled in by itself, and can be moved by hand for this one request.
  const since = page.getByLabel(LABELS.sinceField);
  await expect(since).not.toHaveValue("");
  const picked = await twoDaysBack(page);
  await since.fill(picked);
  await expect(page.getByText(LABELS.sinceManual)).toBeVisible();

  await queueJobs(page, () => page.getByRole("button", { name: LABELS.gatherFeed }).click(), SEEDED_TOPICS.length);
  await runCron(page);

  // One list, every topic in it, each card naming its topic.
  const cards = page.getByRole("link", { name: new RegExp(LABELS.mockItem) });
  for (const topic of SEEDED_TOPICS) {
    await expect(cards.filter({ hasText: topic }).first()).toBeVisible();
  }

  // The next feed starts where this one ended: the field moved on by itself.
  await expect(page.getByText(LABELS.sinceManual)).toHaveCount(0);
  await expect(since).not.toHaveValue(picked);

  // A reload keeps the feed; an article opened from it comes back to it.
  await page.reload();
  await expect(cards.first()).toBeVisible();
  await cards.first().click();
  await expect(page).toHaveURL(/#\/a\//);
  await page.getByRole("button", { name: LABELS.back }).click();
  await expect(page).toHaveURL(/#\/feed$/);

  // Each topic says what its last gathering holds.
  await page.getByRole("button", { name: LABELS.back }).click();
  await expect(page.getByRole("button", { name: new RegExp(`^${SEEDED_TOPICS[0]}.*2 новости`) })).toBeVisible();
});
