# Requirements: year recaps

Owner request 2027-01-01: «сделай мне отдельный раздел с рекапами за прошедший год по каждой теме» — a separate
section of Skill Grower with a recap of the past year for each of his topics.

Defaults chosen without asking (reversible):
- "The past year" is the previous calendar year of the server's clock (UTC): 2026 throughout 2027.
- The topics are the roots of the feed profile (FD-1) in its order, news topics first; a topic that is both news
  and learning gets one recap that covers both angles. Topics with «В ленте: не показывать» get no recap.
- Recaps are written one at a time per account, behind every feed job, so the feed is never starved.
- A recap already written stays when its topic is later removed from the profile; it is never rewritten by the
  server on its own.

## RC: server

- RC-1 THE api SHALL treat as the recap year the calendar year before the current UTC year.
- RC-2 WHEN a feed profile is saved, AND every hour, THE api SHALL queue a `recap` job for the first profile topic
  that has no recap of the recap year, unless the account already has a live recap job; a topic whose recap job
  failed in the last 24 hours is skipped until then.
- RC-3 WHEN a recap job is accepted or failed THE api SHALL queue the next missing topic's recap at once; a recap
  job of the previous year that has not started is dropped when the year changes.
- RC-4 `next_job` SHALL hand out feed jobs first and recap jobs after every other kind; `next_job` with `kind` SHALL
  claim only that kind.
  The cron consumer SHALL never run a recap job.
- RC-5 The recap brief SHALL carry the topic (id, title, brief, focus, excludes, level), the year, the output
  language and the angle: for news — the year's key events month by month, turning points, what it means now,
  facts from several sides for wars and conflicts, local press for local topics (Genoa: Il Secolo XIX); for
  learning — what changed in the field, the important works, tools and ideas, and what to study next.
- RC-6 A recap result SHALL be refused, listing every problem at once, WHEN: its `topic_id` or `year` differ from
  the job's; title or gist is empty; it has fewer than 8 non-empty article blocks; it has fewer than 5 distinct
  https sources; a source is not https, repeats, or has a date outside the year (a review published up to the end
  of March of the next year counts); a timeline entry has a month outside 1–12 or empty text.
- RC-7 Accepted recaps SHALL be stored in the server's own table, one per account, topic and year; a second accepted
  recap for the same topic and year never overwrites the first.
- RC-8 `GET /recaps` SHALL list for the signed-in account the recap year and, per profile topic and per stored
  recap, its topic (under its current name), year, status (`ready`, `writing` while the coworker holds its job under a
  live lease, `failed` while it waits a day after a failed try, `queued` otherwise), and for a ready one its id,
  title, gist and when it was written; `GET /recaps/:id` SHALL return one recap with its article,
  sources and timeline; `POST /recaps/refresh` SHALL queue the next missing recap and answer the list. Same session
  auth and CORS as `/feed`; a foreign or unknown id is 404.
- RC-9 `recap_report` (coworker tool) SHALL report per stored recap: topic, year, blocks, words, sources, sources
  dated in the year, timeline months; and how many recaps are still missing per account.

## RA: app

- RA-1 The home screen SHALL offer «Итоги года» in its header next to «Темы», opening `#/recaps`.
- RA-2 `#/recaps` SHALL show «Итоги <год> года», «Готово N из M», and every topic (a heading) with its state, written
  ones first: a ready recap as a card with its title and gist; one not ready in one line — «Пишется сейчас…»,
  «В очереди» or «Не вышло — попробуем снова завтра»; «Ждёт коворкера — он заходит раз в час» is said once while a
  recap is queued. Opening the list orders the next missing recap. With no topics it says how to get some.
- RA-3 `#/recaps/<topicId>/<year>` SHALL open the recap in the article reader («Итоги года · <тема>», reading
  time, title, gist, body, «Год по месяцам», dated sources); a recap not written yet shows its state and appears by
  itself when delivered; Back returns to the list; a reload keeps the screen; a broken address opens the list.
- RA-4 Every screen of the section SHALL work at 390 px first (the home bar also at 320 px), use the app's own
  controls, give each screen one `h1`, announce status changes politely, and move focus to the heading when a
  screen opens.

## NF

- NF-1 Unit tests for the planner, queueing, checks, routes, client, use cases and components; an E2E spec where
  the test acts as the coworker over `/mcp`; the full E2E suite passes three consecutive clean runs.
- NF-2 Migrations 0001–0010 stay untouched; recaps live in `0011_recaps.sql`.
