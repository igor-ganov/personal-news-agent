# Requirements: coworker engine and one feed

Owner request 2027-01-01 (`~/Projects/temp/skiller-feed/TASK.md`). Two parts: (1) the AI work leaves the paid
API and runs in a coworker (a Claude scheduled task on the owner's subscription) that the app drives through an
MCP server; (2) the app becomes one feed that mixes balanced news on his topics with learning material that
follows a strategy.

Defaults chosen without asking (reversible, stated in the release report):
- The feed is built ahead of time on a schedule (every 12 hours by default: 14 news topics × 2 stories is already 28 stories a run) so that opening the app shows it at once;
  «Обновить» only orders an extra run that the coworker takes on its next hourly round.
- Programs, lessons, quizzes and per-topic news stay, one tap away from the feed («Темы»); nothing is deleted.
- One feed with a «Все / Новости / Учёба» switch, not two screens.
- Generated text is in Russian; linked originals are in any language.

## CW: coworker engine

- CW-1 WHEN a request reaches `POST /mcp` with `Authorization: Bearer <COWORKER_KEY>` (or `COWORKER_KEY_PREVIOUS`
  during a rotation) THE api SHALL answer it as a stateless MCP Streamable HTTP server (JSON answers, protocol
  2025-03-26 … 2025-11-25): `initialize`, `ping`, `tools/list`, `tools/call`; a notification gets 202.
- CW-2 IF the Bearer key is missing or wrong THEN THE api SHALL answer 401 and do nothing; keys are compared in
  constant time; with no key configured `/mcp` is always 401.
- CW-3 WHILE `GENERATOR=coworker` THE cron tick SHALL NOT run queued jobs through any model API; jobs wait for the
  coworker. No model API key is needed for any path in this mode.
- CW-4 `next_job` SHALL claim the oldest queued job of any account (feed jobs first), give it a 45 min lease, and
  return its id, kind, the full instructions (the same system + user prompt the API path used), the JSON Schema of
  the expected result and the search budget; with nothing queued it SHALL say so, so the run can end.
- CW-5 `submit_result(job_id, result)` SHALL validate the result with the same schema the API path used (plus the
  feed rules FD-4); a valid result completes the job exactly as the API path did (posters included); an invalid one
  is refused with every problem listed, and the job stays claimed so the coworker can fix and resubmit.
- CW-6 `report_progress(job_id, note)` SHALL store a short progress note the app already shows, and renew the lease.
- CW-7 `fail_job(job_id, reason)` SHALL end the job as failed with the reason shown to the owner.
- CW-8 A claimed job whose lease expired SHALL go back to the queue (attempt counted); after 3 attempts it fails
  with «Коворкер не справился за 3 попытки».
- CW-9 The app SHALL show, for a queued job in coworker mode, «Ждёт коворкера — он заходит раз в час» instead of
  a spinner that suggests seconds.

## FD: one feed

- FD-1 The app SHALL keep a feed profile on the server (`PUT /feed/profile`), rebuilt from the topic tree whenever
  topics change: each root topic with its role in the feed (news, learning, both, off), brief, focus areas
  (sub-topics included) and excludes. A topic's role is edited in the topic form («В ленте»); default «Новости и учёба».
- FD-2 Every hour THE api SHALL queue a `feed` job for each account with a profile WHEN the last feed run finished
  more than `FEED_EVERY_HOURS` (default 12) hours ago and no feed job is queued or running; `POST /feed/refresh`
  queues one at once (still one at a time).
- FD-3 The feed job input SHALL carry: the window (since the last run, at least 24 h), per news topic an equal quota
  (2 items), the learning tracks chosen for this run (the 3 least recently served, 1 item each) with the concepts
  already covered and the last 5 items of each, and every URL the account was shown in the last 60 days.
- FD-4 A feed result SHALL be refused, with each reason, WHEN: a news item names a topic outside the quota or a
  topic exceeds its quota; a URL is not https, repeats inside the result or was shown in the last 60 days; a news
  item has no date or is older than the window start minus 12 h; a news article has fewer than 3 blocks; a learning
  item names a track not chosen; an «article» learning item has no URL; a «compilation» has fewer than 6 blocks or
  fewer than 2 sources; a learning item has no concept that is not already covered; a topic with a quota has no
  item and no stated gap.
- FD-5 Accepted items SHALL be stored server-side per account (news and learning), never written into the state
  document; `GET /feed` returns them newest first with `kind`, `topic`, `since` and `before` filters.
- FD-6 Opening the app SHALL show the feed: news and learning interleaved, newest first; filters «Все / Новости /
  Учёба», by topic, and «С даты»; every filter lives in the URL path; a card opens the full article in the reader.
- FD-7 A learning card SHALL say it is learning («Учёба · <направление>»), and a compilation says «Подборка ИИ» and
  lists its sources.
- FD-8 The feed screen SHALL say when the next run is due and whether one is ordered or running; an empty feed says
  why («Лента ещё не собиралась — первая сборка в …»).
- FD-9 The owner's account SHALL get the topics from the task: politics, economics, the labour movement and its
  history, the war in Ukraine, crises and other wars, Russia, Italy, Genoa (news); software engineering,
  AI-assisted development, cybersecurity, business, management, psychology (learning), keeping every existing topic.

## QL: quality on the real topics

- QL-1 `feed_report` (coworker tool) SHALL report for the last N runs: items per topic, share of the largest topic,
  median age of news at build time, repeats across runs, and per track the new concepts per run.
- QL-2 A live run on the owner's topics SHALL meet: no topic above 25 % of news items; every news topic present or
  with a stated gap; median news age under 36 h; zero repeated URLs across two consecutive runs; each learning item
  adds at least one new concept and names what it builds on.

## NF

- NF-1 Phone width (390 px) first; every control reachable by keyboard and labelled; the feed scrolls without
  layout shift from images (fixed aspect boxes).
- NF-2 E2E runs on `@igor-ganov/e2e-toolkit`, no sleeps, three clean runs in a row.
- NF-3 Deploy only through CI; the coworker key lives in `~/.secrets/personal-news-agent/coworker-key.txt`, the
  GitHub secret `COWORKER_KEY` and the Worker secret, never in the repo or chat.
