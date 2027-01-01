# Design: year recaps

## D1. Job and storage (RC-1…RC-3, RC-7)

The recap is a coworker job like the feed: task key `recap`, kind `recap`. The unique live-key index keeps one
recap job per account, which is the fairness rule: an account with 14 topics never queues 14 jobs at once.

- Pure planner `services/api/src/recaps/plan.ts`: `recapYear(now)`, `recapTopics(profile)` (news roots, then
  learning roots not already listed; angle `news`, `learning` or `both`), `nextRecap(profile, done, failed, now)`
  → the job input `{ year, language, angle, topic }` or nothing.
- Store `services/api/src/recaps/store.ts`: `queueRecap(env, accountId)` reads the profile, the ready topic ids of
  the year and the topics whose recap job failed in the last 24 h, and enqueues the next one; `queueDueRecaps`
  runs it for every account with a profile on the hourly tick; the profile route calls it after `queueFeed`.
- `migrations/0011_recaps.sql`: `recaps(id, account_id, topic_id, topic_title, angle, year, title, gist, article,
  timeline, sources, job_id, created_at)`, `UNIQUE(account_id, topic_id, year)`. Only accepted recaps are rows;
  "queued" and "writing" are derived from the profile and the live job, so there is no state to fall out of step.

## D2. Brief and checks (RC-4…RC-6)

`packages/agent/src/recap/recap-job.ts`: `RecapJobInput`, `recapResultSchema` (topic_id, year, title, gist,
article — the digest's `articleBlockSchema` —, timeline `{month, text}[]`, sources `{title, url, published_at}[]`),
`recapBrief(input)` → `JobBrief` with the angle-specific instructions. Checker `services/api/src/recaps/check.ts`
returns every problem at once, like `checkFeed`. `claimNextForCoworker(env, kind?)` keeps `feed` first; the
`next_job` tool passes an optional `kind`. `pendingJobs` excludes `recap` as it excludes `feed`.

## D3. API (RC-8, RC-9)

`services/api/src/recaps/routes.ts` (`recapsApp`), mounted like the feed with its own CORS block. The list merges
profile topics (in profile order) with stored recaps of any topic for the year. `recap_report` in
`recaps/report-tool.ts`, numbers from the pure `recaps/report.ts`.

## D4. App (RA-1…RA-4)

- core `recaps/recap.ts`: `Recap`, `RecapEntry`, `RecapStatus`.
- auth `recaps.ts`: `createRecapClient(transport)` reads the untrusted answers into those types.
- app: `RecapGateway` port, `createRemoteRecaps` adapter, use cases `loadRecaps`, `loadRecap(topicId, year)` (list,
  then the item by id), `refreshRecaps`.
- ui: routes `{ name: "recaps" }` ↔ `#/recaps`, `{ name: "recap", topicId, year }` ↔ `#/recaps/<topicId>/<year>`;
  `pna-recap-list` (presentational); `pna-article-view` gets `timeline` and `sourcesHeading`.
- mobile: `pna-recaps-screen`, `pna-recap-screen`; «Итоги года» in the home bar. The list keeps its last answer in
  memory (as the feed does), so Back shows it at once.
