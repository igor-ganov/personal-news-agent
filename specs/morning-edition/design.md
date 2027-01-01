# Design: «Утренний выпуск»

## D1. Edition model — pure, in `@pna/core` (ED-1…ED-8, ED-12)

`packages/core/src/feed/edition.ts`, no I/O:

- `sectionRules`: an ordered table of `{ key, title, match: RegExp, titleOf? }`. `sectionOf(topicTitle)` returns the
  first rule whose stem regex matches the lower-cased title, else a fallback `{ key: "topic:<id>", title }`. Region
  rules (Россия, Италия) name their section by their member topics («Италия и Генуя») when two or fewer, so a
  user with only «Италия» gets «Италия». Strategy table instead of branching.
- `buildEdition(items, options)` → `Edition`:
  - `run` = the items with the newest `addedAt` (server order is newest run first); `previous` = the run before.
  - `lead` = the item flagged `lead`, else the first news item of the first section.
  - `sections[]` = `{ key, title, stories: FeedItem[] }` in rule order then first appearance; per topic the first
    item is a story, the rest go to `brief`.
  - `lesson` = first learning item with `step` (count of the track's items in the page up to it) and its place
    `lessonAfter` = `ceil(sections.length / 2)`.
  - `order` = reading order (lead, sections with lesson in place, brief) — used by «Дальше в выпуске» and progress.
  - `yesterday` = unread items of `previous`.
- `editionProgress(order, readIds)` → `{ read, total, minutesLeft, done }` with `readingMinutes` per item.
- `editionTitle(finishedAt)` → «Утренний выпуск» / «Вечерний выпуск» by local hour.
- `readLog`: `markRead(ids, id)` keeps the newest 2 000, no duplicates (pure list ops).

Alternatives rejected: the coworker assigning sections (costs tokens, drifts between runs, unknown to old items);
server-side sectioning (the server must not learn UI grouping, and titles already ride on each item).

## D2. Notes, terms and the lead — coworker, server, client (NT-1…NT-6, ED-1)

- Agent (`packages/agent/src/feed/feed-job.ts`): `note: string`, `terms: {term, explanation}[]` on both item
  schemas; `lead: string` on the result. No optional fields (strict tool schema rule); "" and [] mean none.
  FEED_SYSTEM gains a NOTES AND TERMS paragraph with the NT-1 rules and the lead rule.
- Server check (`services/api/src/feed/check.ts`): `noteProblems`, `termProblems`, `leadProblems`, appended to
  `checkFeed`; a term must occur in `gist + blocks text` (case-insensitive, whitespace-normalised).
- Migration `0012_feed_notes.sql`: `feed_items.note TEXT NOT NULL DEFAULT ''`, `terms TEXT NOT NULL DEFAULT '[]'`,
  `lead INTEGER NOT NULL DEFAULT 0`. Old rows read as no note, no terms, not lead.
- `FeedItem` gains optional `note?`, `terms?: readonly FeedTerm[]`, `lead?: true` (absent = none, so old clients
  and fixtures keep working). `readFeedItem` in `@pna/auth` reads them defensively.
- `FeedStatus.edition?: number` = `COUNT(*)` of the account's done runs; `readFeedStatus` reads it.
- `feed_report` adds per run `notes` and `terms` counts (NT-6).

## D3. Read log on the device (ED-8, ED-9)

`apps/mobile/src/app/reading.ts`: a tiny store over the platform KV (`pna.feed.read.v1`, JSON array), loaded once
at start, with `isRead`, `markRead` and a subscribe hook; the feed item screen marks on open, the home screen passes
`readIds` to the UI. Pure list ops come from core. No server table: the log is a reading aid, not data to keep.

## D4. UI structure (ED, NT-4, NT-5)

- The home screen renders `<pna-edition>` when no filter is set (ED-11) and the plain list otherwise;
  `pna-home-feed controls-only` sits in the edition's `archive` slot with the kind chips and folded filters, so a
  filter is one tap away. An empty or loading page shows the skeleton (MO-7).
- Routes: `#/at/end` opens the edition at its end block (the last article's «К концу выпуска»);
  `#/f/<id>/t/<n>` is an article with term `n` open, so Android Back closes the sheet. «Дальше в выпуске»
  replaces the history entry, so Back from any article returns to the edition.
- `pna-edition` (new, `packages/ui/src/digests/pna-edition.ts`): sticky edition header (progress text, condensed
  title, section chips with one sliding indicator, `role=progressbar` bar), masthead `<hgroup>`, lead `<article>`,
  sections (`<section aria-labelledby>`, `<h2>`, stories as `<article>` with `<h3><a>` stretched by `::after`),
  lesson block, brief `<ol>`, end block, «Вчера». Events: `feed-refresh` unchanged.
- `edition-story.ts`: story/lead/lesson/brief templates and their CSS, shared with the filtered list's cards.
- `pna-term-sheet` (new): `<dialog>` opened with `showModal()`, `aria-labelledby` the term, «Понятно» button;
  closes on Escape (native `cancel`), backdrop click and the button; focus returns to the opener (native dialog
  behaviour plus an explicit `focus()` for WebViews that do not restore it).
- `pna-article-view` gains `note`, `terms`, `next` (`{ href, label, title }`): notes under the standfirst,
  `markTerms(text, terms, used)` splits text into strings and term buttons (first occurrence per term across the
  article); «Дальше в выпуске» as a solid block link at the end (concept 1 detail).
- Filtered list cards use the same story template (rules, condensed headlines), so both views read as one paper.

## D5. Look (VD-1…VD-5)

Tokens in `tokens.ts` (names kept, values changed, new ones added):

| token | light | dark |
|---|---|---|
| `--pna-bg`, `--pna-surface` | #f7f5f0 | #191816 |
| `--pna-surface-2` (lesson box) | #efebe2 | #23211e |
| `--pna-text`, `--pna-rule` | #1d1c1a | #efeae0 |
| `--pna-text-dim` | #4c4a45 | #b3ac9f |
| `--pna-line` (hairline, decorative) | #cfc9bd | #45413a |
| `--pna-border` (control edges, 3:1+) | #6f6a62 | #9a9387 |
| `--pna-spot` (red) | #91241c (7.7:1) | #f19383 (7.9:1) |
| `--pna-note` (terracotta) | #7e3412 | #f0a47a |
| `--pna-mark` (highlighter) | #f1e3b5 | #4a3f22 |

`--pna-head: "Noto Serif Variable"` with `font-stretch: 62.5%` (the `wdth` axis of
`@fontsource-variable/noto-serif/wdth.css`, Latin + Cyrillic woff2 subsets); `--pna-font` Literata, `--pna-hand`
Caveat. Root font-size 100 % (was 16 px, which ignored the system setting in browsers). Headings in every screen use
`--pna-head`; the app bar title too. The hand-drawn frame of `ui-button primary` becomes a solid ink block; secondary
keeps an underline, now straight; `ui-chip selectable` marks the chosen word with an ink underline and bold weight
instead of a drawn oval; the app bar's drawn rule becomes a straight 1 px rule (double on the home masthead). The
pencil add button and drawn icons stay (they are controls of the library and read as ink).

## D6. Motion (MO-1…MO-9)

All motion lives in CSS, switched by classes/attributes that JS sets from observers; `motionCss` in `tokens.ts`
holds the shared durations (`--pna-dur-press: 80ms`, `--pna-dur-release: 180ms`, `--pna-dur-1: 180ms`,
`--pna-dur-2: 250ms`, `--pna-dur-3: 320ms`), `--pna-rise: 12px`, `--pna-stagger: 50ms`,
`--pna-ease-out: cubic-bezier(0.2, 0.8, 0.2, 1)` and `--pna-ease-in: cubic-bezier(0.4, 0, 1, 1)`; a
`@media (prefers-reduced-motion: reduce)` block zeroes durations, rise and stagger.

- Condense (MO-1): an IntersectionObserver on the masthead toggles `data-condensed` on the sticky header; the small
  title transitions opacity + translateY. No scroll listeners.
- Reveal (MO-2): one IntersectionObserver per `pna-edition` marks `[data-reveal]` nodes `data-shown` once; CSS hides
  only `:host([data-motion]) [data-reveal]:not([data-shown])`, and `data-motion` is set after the observer is
  attached, so no content is hidden without a way to show it. `--i` (index in section, capped at 4) sets the delay.
- Press (MO-3): `:active { transform: scale(0.985) }` on stories (`article:has(a:active)`), chips and buttons, 120 ms.
- Shared headline (MO-4): the shell wraps a route change in `document.startViewTransition` when available and
  motion is allowed. Chromium ignores a `view-transition-name` a shadow tree sets on its own elements, so the
  name comes from the document: the tapped story's headline gets `part="vt-headline"` (set on click), the article
  `h1` carries the same part, every screen and `pna-app` forward it with `exportparts`, and `tokens.ts` says
  `pna-app::part(vt-headline) { view-transition-name: pna-headline }`. Verified in Chromium: the
  `::view-transition-group(pna-headline)` pair runs. Without the API the new screen plays its own fade-rise. The
  transition callback awaits the new screen's `updateComplete` chain (never a `requestAnimationFrame`, which
  does not fire while rendering is paused for the transition).
- Progress (MO-5): the bar is a `transform: scaleX(var(--p))` fill; the end block is observed and gets `data-done`
  once, which starts the rule-draw (scaleX from centre) and tick (opacity/scale) animation.
- Sheet (MO-6): `dialog[open]` slide-up keyframes; closing sets `data-closing`, waits for `animationend` (or closes
  at once under reduced motion / when no animation runs), then `close()`.
- Skeleton (MO-7): grey bars in the story layout; a `::after` gradient moved by `translateX` (1.4 s linear, four sweeps,
  the only linear motion — a constant sweep); off under reduced motion.
- Chip indicator (MO-8): a single `span.indicator` positioned by `transform: translateX(x) scaleX(w)` from the
  current chip's `offsetLeft/offsetWidth`; the current section is picked by an IntersectionObserver with a top
  root margin under the sticky header.

Performance budget: observers only (no scroll handlers), transform/opacity only, `will-change` never left on, no
layout reads in animation frames except one `offsetLeft/offsetWidth` read per current-section change.

## D7. Tests

- Core: `edition.test.ts` (sections, fallback, region titles, lead fallback, lesson step/placement, brief, order,
  yesterday, progress, read log cap, title by hour).
- Agent: brief mentions notes/terms/lead; schema has the fields.
- Server: `feed.test.ts` refusals per NT-2 and storage/round trip of note/terms/lead; status `edition`.
- Auth: `readFeedItem`/`readFeedStatus` read new fields, ignore malformed ones.
- UI: `pna-edition.test.ts` (structure, chips, progress text, end marker, yesterday), `pna-article-view.test.ts`
  (note, term buttons, next link), `terms.test.ts` (marking), `pna-term-sheet.test.ts`.
- E2E `e2e/edition.spec.ts`: coworker delivers notes/terms/lead; masthead, lead, sections, lesson, brief, end;
  open lead → term explainer (open, Escape, focus back) → «Дальше в выпуске» through the edition → back → progress
  says all read → end marker `data-done`. Existing `home.spec.ts` adapts to the edition (filtered list checks stay).
