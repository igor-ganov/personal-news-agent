# Requirements: «Утренний выпуск» — the feed as a finite edition

Owner decision 2027-01-01: of five concepts (mockups in the job's `concepts/`), concept 1 «Утренний выпуск» plus,
from concept 3 «Поля», the handwritten "why it matters to you" notes and in-text term explainers. It is a content
change (the coworker writes notes, terms and picks a lead) and an app-wide visual redesign in the broadsheet direction.
Owner addition the same day: «проработай и дизайн, он скучный, не анимированный» — purposeful motion is part of it.

Defaults chosen without asking (reversible, stated in the release report):
- The edition is the latest feed run. Earlier runs are not lost: their unread items are listed under «Вчера» after
  the end marker, and every item stays reachable through the filters (kind, topic, date), which show a plain list.
- Read state is kept on the device only (no server change): opening an article marks it read. A second device
  starts unread; syncing it is not worth a schema change until the owner asks.
- Sections come from a default mapping of root topic titles (Russian and English stems) to five newspaper sections;
  a topic no rule matches gets a section of its own, titled by the topic. No per-user editor yet.
- Terms are explained in the article (standfirst and body), not on feed cards: a card is one link, and a button
  inside it would be a nested control.

## ED: the edition (home feed without filters)

- ED-1 WHEN the home feed opens with no filter THE app SHALL show the latest run as an edition: a masthead
  «Утренний выпуск» («Вечерний выпуск» when the run finished between 15:00 and 03:00 local time), its date, its
  number («№ N», N = finished runs of the account, sent by the server as `status.edition`; absent from an older
  server = no number) and the item count («N материалов»).
- ED-2 THE edition SHALL open with one lead story: the news item the coworker marked as lead; IF none is marked
  (older runs) THEN the first news item of the first section.
- ED-3 THE remaining news SHALL be grouped into sections by the item's root topic: «Мир и война», «Экономика и
  труд», «Россия», «Италия и Генуя» (titled by its member topics), «Инженерия и ИИ», in that order, then one section
  per unmapped topic in the order the topics first appear. Each topic's first item is a full story (kicker,
  headline, gist, note); its further items go to «Коротко об остальном».
- ED-4 THE first learning item SHALL be shown as «Урок выпуска» between the sections (after the first half of
  them): track, step («шаг N» = how many items of this track the feed holds up to and including it), headline,
  gist, what it builds on and what is new, and a primary «Открыть урок» action. Further learning items are full
  stories in their topic's section, labelled «Учёба · <направление>».
- ED-5 «Коротко об остальном» SHALL list the remaining items as numbered headline links.
- ED-6 THE edition SHALL end with «На этом выпуск всё», when the next edition comes (from `status.nextRunAt`, or
  «уже собирается» while a run is ordered/running) and «Непрочитанное перейдёт в раздел «Вчера»».
- ED-7 WHEN the previous run has unread items THE app SHALL list them under «Вчера» after the end marker.
- ED-8 THE header SHALL show «Прочитано N из M · осталось около X мин» (X = reading minutes of unread items, at
  least 1 while any is unread; «Выпуск прочитан» when all are) and a progress bar exposed as `role=progressbar`
  with the same text as its value text.
- ED-9 WHEN an article of the feed is opened THE app SHALL mark it read on this device; a read story is shown
  dimmed with a visually hidden «прочитано»; the read log keeps at most 2 000 ids, oldest dropped.
- ED-10 THE header SHALL carry section chips («Главное», each section, «Урок», «Коротко»); WHEN one is pressed THE
  app SHALL scroll to that section and move focus to its heading; WHILE scrolling THE chip of the section in view
  SHALL be marked current (`aria-current="true"`).
- ED-11 WHEN any filter is set (kind, topic or date) THE app SHALL show the plain filtered list of v0.11 (same
  addresses, same behaviour); the edition is the unfiltered home only.
- ED-12 An article opened from the edition SHALL end with «Дальше в выпуске · K из M» linking to the next item of
  the edition in reading order (lead, sections with the lesson in place, brief list); the last one links back to
  the end of the edition.

## NT: notes and term explainers

- NT-1 THE coworker's feed result SHALL carry, per news and learning item, `note` (one line "why it matters to
  you", or "") and `terms` (0–3 `{term, explanation}`), and at the top `lead` (the url of the most important news
  item, or "" when there is no news). The brief SHALL say: a note only with a concrete reason tied to the owner's
  topics, roughly one item in three, never filler, neutral wording, no facts beyond the article; terms only for
  hard words that appear verbatim in the gist or article, explained in one or two plain sentences.
- NT-2 THE server SHALL refuse a result (FD-4, every reason listed) WHEN a note is longer than 140 characters or
  spans lines; a term does not occur (case-insensitive) in that item's gist or article text; an item has more than
  3 terms, a repeated term, or an empty term/explanation or an explanation over 300 characters; `lead` is not the url of a news
  item of the result (or non-empty without news).
- NT-3 Accepted notes, terms and the lead flag SHALL be stored (migration 0012) and returned by `GET /feed` and
  `GET /feed/:id` as `note`, `terms`, `lead`; items stored before have none and render as before.
- NT-4 THE app SHALL render a note as a handwritten line (Caveat) in the note colour under the gist on edition
  stories and under the standfirst in the article, preceded by a visually hidden «Почему это важно вам:».
- NT-5 THE article SHALL render every term occurrence's first appearance (in the standfirst or body) as an inline
  button with a dotted underline and a highlighter mark; WHEN pressed THE app SHALL open an explainer sheet
  (modal dialog, labelled by the term) with the explanation and «Понятно»; Escape, «Понятно» or a tap outside close
  it and focus returns to the term.
- NT-6 `feed_report` SHALL count notes and terms per run so their rate can be judged (QL).

## VD: broadsheet look, app-wide

- VD-1 Type: headlines in Noto Serif extra-condensed (bundled variable font, `wdth` axis), text in Literata, notes
  in Caveat; every face ships with the app (works offline in Android WebView). Sizes in rem from a 100 % root, so
  the system font size scales the app.
- VD-2 Colour: paper and ink, one red accent (spot) for kickers' topic, current chip, lesson rule and progress; a
  terracotta note colour; light and dark (warm graphite, coral spot) following the system. Body text ≥ 7:1 (AAA),
  dim text ≥ 7:1 where feasible and never below 4.5:1, rules ≥ 3:1 where they carry meaning.
- VD-3 Rules instead of cards: double rules for masthead and end, 2 px rules under section heads, hairlines between
  stories; no shadows, no rounded cards.
- VD-4 The feed, article view, topics list and topic screen, recaps and settings SHALL use the same tokens, header
  and type scale; controls stay the project's components (`ui-button`, `ui-chip`, `ui-icon-button`, …), restyled:
  primary = solid ink block, secondary = underlined word, chips = word with the ink/spot underline.
- VD-5 Tap targets ≥ 44 px; every control keyboard reachable with a visible focus ring; at 200 % text no
  horizontal scroll at 390 px.

## MO: motion

- MO-1 WHEN the masthead scrolls out THE header SHALL condense: the small edition title fades and slides into the
  sticky bar (opacity/transform, ≤ 250 ms); scrolling back reverses it.
- MO-2 Sections and stories SHALL reveal once as they enter the viewport: fade and rise 8 px, 280 ms ease-out,
  staggered 40 ms within a section (at most 6 steps); content is never hidden before the observer runs.
- MO-3 Stories, chips and buttons SHALL answer a press at once (scale/translate ≤ 120 ms); `ui-button` and
  `ui-chip` carry it for every screen.
- MO-4 WHEN a story opens its article THE headline SHALL travel into the article title with a View Transition where
  the WebView supports it; otherwise the article screen fades and rises in (200 ms).
- MO-5 THE progress bar SHALL fill smoothly (transform, 300 ms); WHEN the end marker comes into view THE end block
  SHALL play a short "done" flourish once (rules draw from the centre, a tick appears) and carry `data-done`.
- MO-6 THE term sheet SHALL slide up and its backdrop fade in (250 ms), and slide down on close.
- MO-7 WHILE the first page loads THE feed SHALL show a skeleton of the masthead and four stories with a soft
  shimmer, announced once as «Загружаем выпуск…».
- MO-8 THE current-chip indicator SHALL be one bar that slides and resizes to the current chip (transform,
  250 ms) and keeps the current chip scrolled into view in the chip row.
- MO-9 Durations 120–350 ms, ease-out curves, no bounce; only transform and opacity animate (the skeleton shimmer
  moves a gradient layer by transform). WHILE `prefers-reduced-motion: reduce` every animation and transition
  above SHALL be off (state changes still happen, instantly).

## NF

- NF-1 Unit tests for edition building, sections, progress, read log, note/term checks, term marking; E2E (the
  test acts as the coworker and delivers a feed with notes and terms, then reads the edition, opens a term
  explainer, follows «Дальше в выпуске» and reaches the end marker); motion checked only as states (classes,
  attributes), never by waiting for time.
- NF-2 Full suite: three consecutive clean runs, no retries, no timeouts.
- NF-3 Role reviews (PO, designer, QA, accessibility) on 390 px screenshots, light and dark, of the real app, and
  motion judged from frame sequences.
