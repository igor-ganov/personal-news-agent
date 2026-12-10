import { expect, type Page } from "@playwright/test";

const API = `http://127.0.0.1:${process.env.E2E_API_PORT ?? "18787"}`;

const isSubmission = (url: string, method: string, status: number): boolean =>
  method === "POST" && new URL(url).pathname === "/jobs" && status === 202;

/**
 * Presses a button that queues `count` generation jobs and waits until the
 * server has accepted every one. The app marks the work busy before the
 * request lands, so the busy state alone would let a cron tick run first.
 */
export const queueJobs = async (page: Page, press: () => Promise<void>, count: number): Promise<void> => {
  let accepted = 0;
  const done = new Promise<void>((resolve) => {
    const listener = (response: import("@playwright/test").Response): void => {
      if (!isSubmission(response.url(), response.request().method(), response.status())) return;
      accepted += 1;
      if (accepted < count) return;
      page.off("response", listener);
      resolve();
    };
    page.on("response", listener);
  });
  await press();
  await done;
};

/** Fires the Worker's cron now — the minute tick that picks up queued generation. */
export const runCron = async (page: Page): Promise<void> => {
  const response = await page.request.get(`${API}/__scheduled?cron=*+*+*+*+*`);
  expect(response.ok()).toBe(true);
};
