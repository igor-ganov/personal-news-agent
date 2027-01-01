# Tasks

- [ ] T1 E2E suite onto `@igor-ganov/e2e-toolkit` (NF-2) — before any new spec.
- [ ] T2 Shared call table in `@pna/agent` (`briefOf`, `acceptResult`); provider reads it (D1). Tests first.
- [ ] T3 `/mcp` with key check, tools next_job / report_progress / submit_result / fail_job; lease migration;
      `GENERATOR=coworker` turns the cron consumer off (CW-1…CW-8). Tests first.
- [ ] T4 Feed server: profile route, planner, checker, storage, hourly queueing, `/feed`, `/feed/refresh`,
      `feed_report` (FD-2…FD-5, QL-1). Tests first.
- [ ] T5 Core: `FeedRole`, `feedProfile(state)`; app: FeedPort, profile push (FD-1).
- [ ] T6 UI: home feed with filters in the path, learning badge, status, empty state; topic form «В ленте»;
      routes moved (FD-6…FD-8, CW-9). Unit + E2E first, phone screenshots.
- [ ] T7 Owner topics migration (FD-9).
- [ ] T8 Role reviews (PO, designer, QA, a11y) on phone screenshots; fixes.
- [ ] T9 Release through CI: COWORKER_KEY secret, deploy, APK.
- [ ] T10 Connector + Cowork task; two live rounds; `feed_report` against QL-2; fixes; `quality.md`.
