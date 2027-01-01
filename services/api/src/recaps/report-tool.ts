import { instantOf, recapYear } from "@pna/core";
import type { CoworkerTool } from "../coworker/tools.js";
import { readProfile } from "../feed/store.js";
import type { JobStore } from "../jobs/db.js";
import { recapReport } from "./report.js";
import { recapsOfYear } from "./store.js";

/** RC-9: the quality numbers of the year's recaps of every account, for the live check. */
export const recapReportTool = (store: JobStore): CoworkerTool => ({
  name: "recap_report",
  description:
    "Reports the year recaps written so far: per recap its blocks, words, sources, sources dated in the year and " +
    "timeline months, and per account the topics still missing. For checking the recaps, not for writing them.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
  run: async () => {
    const now = instantOf(Date.now());
    const { results } = await store.DB.prepare("SELECT account_id FROM feed_profiles").all<{ account_id: string }>();
    const profiles = await Promise.all(
      (results ?? []).map(async (row) => ({ accountId: row.account_id, profile: await readProfile(store, row.account_id) })),
    );
    const report = recapReport(
      now,
      await recapsOfYear(store, recapYear(now)),
      profiles.flatMap((one) => (one.profile ? [{ accountId: one.accountId, profile: one.profile }] : [])),
    );
    return { text: JSON.stringify(report) };
  },
});
