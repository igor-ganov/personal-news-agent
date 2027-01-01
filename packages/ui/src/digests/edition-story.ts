import { articleMinutes, type FeedItem } from "@pna/core";
import { css, html, nothing, type TemplateResult } from "lit";
import { drawnIcon } from "../sketch/icons.js";
import { formatAround } from "./feed-item.js";

/*
 * The pieces an edition is printed from (ED-2…ED-5, NT-4). Russian strings are
 * the app's UI copy. Every story is an <article> whose only link is its
 * headline, stretched over the whole story, so a screen reader reads it short
 * and a thumb can tap anywhere on it.
 */

/**
 * The part the headline that travels into the article is exposed as (MO-4).
 * Chrome ignores a view-transition-name set by a shadow tree's own styles, so
 * the name comes from the document: `pna-app::part(vt-headline)`, each screen
 * forwarding the part with `exportparts`.
 */
export const HEADLINE_PART = "vt-headline";

/** The item whose headline is exposed as that part: the one opened last. */
let namedId = "";

/**
 * Exposes the tapped headline as the transition part before the address
 * changes, taking it off whichever headline had it, so one element carries it.
 */
const nameOnTap = (id: string) => (event: Event): void => {
  namedId = id;
  const heading = event.currentTarget instanceof HTMLElement ? event.currentTarget.closest("h2, h3") : undefined;
  const root = heading?.getRootNode();
  if (!(heading instanceof HTMLElement) || !(root instanceof ShadowRoot)) return;
  root.querySelectorAll("[data-headline]").forEach((other) => other.removeAttribute("part"));
  heading.setAttribute("part", HEADLINE_PART);
};

const headlinePart = (id: string): string | typeof nothing => (id === namedId ? HEADLINE_PART : nothing);

/** Where a story links to, given by the screen. */
export type HrefOf = (item: FeedItem) => string;

const topicLabel = (item: FeedItem): string => (item.kind === "learning" ? `Учёба · ${item.topicTitle}` : item.topicTitle);

const minutesOf = (item: FeedItem): number => articleMinutes(item.article);

/** «<Topic> · Source · 07:10 · 4 мин», the topic in the spot colour; a read item says so to a screen reader. */
export const kickerOf = (item: FeedItem, read: boolean, now: Date, withTopic = true): TemplateResult => {
  const origin = item.format === "compilation" ? "Подборка ИИ" : item.sourceTitle;
  const rest = [origin, item.publishedAt ? formatAround(item.publishedAt, now) : "", minutesOf(item) > 0 ? `${minutesOf(item)} мин` : ""]
    .filter((part) => part.length > 0)
    .join(" · ");
  return html`<p class="kicker">
    ${withTopic ? html`<b>${topicLabel(item)}</b>${rest ? " · " : ""}` : nothing}${rest}${read
      ? html`<span class="read-mark"> · прочитано</span>`
      : nothing}
  </p>`;
};

/** NT-4: the handwritten line in the margin, said as what it is. */
export const noteLine = (note: string | undefined): TemplateResult | typeof nothing =>
  note
    ? html`<p class="note">${drawnIcon("arrow")}<span><span class="visually-hidden">Почему это важно вам: </span>${note}</span></p>`
    : nothing;

const headline = (item: FeedItem, href: string, level: "h2" | "h3", id: string): TemplateResult =>
  level === "h2"
    ? html`<h2 id=${id} data-headline part=${headlinePart(item.id)}><a href=${href} @click=${nameOnTap(item.id)}>${item.title}</a></h2>`
    : html`<h3 id=${id} data-headline part=${headlinePart(item.id)}><a href=${href} @click=${nameOnTap(item.id)}>${item.title}</a></h3>`;

export interface StoryContext {
  readonly hrefOf: HrefOf;
  readonly readIds: ReadonlySet<string>;
  readonly now: Date;
}

/** ED-2: the lead story, large, at the top of the edition. */
export const leadStory = (item: FeedItem, ctx: StoryContext): TemplateResult => {
  const read = ctx.readIds.has(item.id);
  return html`<article class="story lead ${read ? "read" : ""}" aria-labelledby="h-${item.id}" data-reveal style="--i: 0">
    ${kickerOf(item, read, ctx.now)} ${headline(item, ctx.hrefOf(item), "h3", `h-${item.id}`)}
    ${item.gist ? html`<p class="gist">${item.gist}</p>` : nothing} ${noteLine(item.note)}
  </article>`;
};

/** ED-3: a full story of a section; `i` staggers its reveal. */
export const story = (item: FeedItem, ctx: StoryContext, i: number): TemplateResult => {
  const read = ctx.readIds.has(item.id);
  return html`<article
    class="story ${read ? "read" : ""}"
    aria-labelledby="h-${item.id}"
    data-reveal
    style="--i: ${Math.min(i, 4)}"
  >
    ${kickerOf(item, read, ctx.now)} ${headline(item, ctx.hrefOf(item), "h3", `h-${item.id}`)}
    ${item.gist ? html`<p class="gist">${item.gist}</p>` : nothing} ${noteLine(item.note)}
  </article>`;
};

/** ED-4: the lesson of the edition, the one filled box of the page. */
export const lessonBlock = (item: FeedItem, step: number, ctx: StoryContext): TemplateResult => {
  const builds = item.buildsOn.length > 0 ? `Опирается на ${item.buildsOn.map((one) => `«${one}»`).join(", ")}.` : "";
  const fresh = item.concepts.length > 0 ? `новое: ${item.concepts.join(", ")}` : "";
  const meta = [minutesOf(item) > 0 ? `${minutesOf(item)} мин` : "", fresh].filter(Boolean).join(" · ");
  return html`<section class="lesson" id="s-lesson" aria-labelledby="lesson-h" data-reveal>
    <h2 id="lesson-h" class="section-label" tabindex="-1">Урок выпуска</h2>
    <p class="track">${item.topicTitle} · шаг ${step}${item.format === "compilation" ? " · подборка ИИ" : ""}</p>
    <article class="story" aria-labelledby="h-${item.id}">
      ${headline(item, ctx.hrefOf(item), "h3", `h-${item.id}`)}
      ${item.gist ? html`<p class="gist">${item.gist}</p>` : nothing}
      ${builds ? html`<p class="builds">${builds}</p>` : nothing} ${meta ? html`<p class="meta">${meta}</p>` : nothing}
      ${noteLine(item.note)}
      <span class="open" aria-hidden="true">Открыть урок ${drawnIcon("next")}</span>
    </article>
  </section>`;
};

/** ED-5, ED-7: a numbered list of headlines. */
export const briefList = (items: readonly FeedItem[], ctx: StoryContext): TemplateResult =>
  html`<ol class="brief-list">
    ${items.map(
      (item) =>
        html`<li class=${ctx.readIds.has(item.id) ? "read" : ""}>
          <a
            href=${ctx.hrefOf(item)}
            aria-labelledby="bt-${item.id}"
            aria-describedby="bk-${item.id}"
            @click=${nameOnTap(item.id)}
            ><span class="brief-topic" id="bk-${item.id}"
              >${topicLabel(item)}${ctx.readIds.has(item.id) ? html`<span class="read-mark"> · прочитано</span>` : nothing}</span
            >
            <span id="bt-${item.id}" data-headline part=${headlinePart(item.id)}>${item.title}</span></a
          >
        </li>`,
    )}
  </ol>`;

export const editionStoryCss = css`
  a {
    color: inherit;
    text-decoration: none;
  }

  a:focus-visible {
    outline: 2px solid var(--pna-text);
    outline-offset: 2px;
  }

  article.story {
    position: relative;
    isolation: isolate;
    padding: var(--pna-gap) 0;
    border-bottom: 1px solid var(--pna-line);
  }

  /*
   * MO-3: a press tints the whole story at once. Nothing inside moves: a transform on the headline would make it
   * the containing block of the stretched link, and a tap on the gist or the note would then open nothing.
   */
  article.story::before {
    content: "";
    position: absolute;
    inset: 0;
    z-index: -1;
    background: var(--pna-surface-2);
    opacity: 0;
    transition: opacity var(--pna-dur-release) var(--pna-ease-out);
  }

  article.story:has(a:active)::before {
    opacity: 1;
    transition-duration: var(--pna-dur-press);
  }

  /* The headline's link covers the story: one link, the whole story to tap. */
  article.story h2 a::after,
  article.story h3 a::after {
    content: "";
    position: absolute;
    inset: 0;
  }

  .kicker {
    margin: 0;
    font-size: 0.8125rem;
    line-height: 1.4;
    color: var(--pna-text-dim);
  }

  .kicker b {
    color: var(--pna-spot);
    font-weight: 650;
  }

  article.story h3 {
    margin: 4px 0;
    font-size: 1.25rem;
    line-height: 1.2;
  }

  .gist {
    margin: 0;
    font-size: 0.9375rem;
    line-height: 1.45;
    color: var(--pna-text-dim);
    text-wrap: pretty;
  }

  /* A read story says so in words too (.read-mark); the lead keeps its ink, so a read edition never looks disabled. */
  article.story.read:not(.lead) h3 {
    color: var(--pna-text-dim);
  }

  .read-mark {
    white-space: nowrap;
  }

  article.lead {
    padding: var(--pna-gap) 0 var(--pna-gap-lg);
    border-bottom: 1px solid var(--pna-rule);
  }

  /* Large system text never breaks a word of the lead in two: it hyphenates, and the size stops growing at 12vw. */
  article.lead h3 {
    margin: 6px 0 var(--pna-gap-sm);
    font-size: min(2.125rem, 12vw);
    hyphens: auto;
    line-height: 1.05;
  }

  article.lead .gist {
    font-size: 1.0625rem;
    line-height: 1.5;
    color: var(--pna-text);
  }

  /* NT-4: a note in the margin, in the hand, never italic or dimmed. */
  .note {
    display: flex;
    gap: 6px;
    align-items: baseline;
    margin: var(--pna-gap-sm) 0 0;
    font-family: var(--pna-hand);
    font-size: 1.3rem;
    font-weight: 600;
    line-height: 1.3;
    color: var(--pna-note);
  }

  .note .icon {
    width: 16px;
    height: 16px;
    flex: none;
    align-self: center;
  }

  .note .icon path {
    stroke: currentColor;
  }

  section.lesson {
    margin: var(--pna-gap-lg) 0 0;
    padding: var(--pna-page);
    background: var(--pna-surface-2);
    border-top: 3px solid var(--pna-spot);
  }

  section.lesson .section-label {
    display: inline;
    margin: 0;
    font-family: var(--pna-font);
    font-stretch: normal;
    font-size: 0.875rem;
    font-weight: 650;
    color: var(--pna-spot);
  }

  section.lesson .track {
    display: inline;
    margin: 0;
    font-size: 0.875rem;
    color: var(--pna-text);
  }

  section.lesson .track::before {
    content: " · ";
  }

  section.lesson article.story {
    padding: 0;
    border: none;
  }

  section.lesson h3 {
    margin: var(--pna-gap-sm) 0;
    font-size: 1.4rem;
    line-height: 1.15;
  }

  section.lesson .gist,
  section.lesson .builds,
  section.lesson .meta {
    margin: 0 0 var(--pna-gap-sm);
    font-size: 0.9375rem;
    color: var(--pna-text);
  }

  section.lesson .open {
    display: inline-flex;
    align-items: center;
    gap: var(--pna-gap-sm);
    min-height: 48px;
    margin-top: var(--pna-gap-sm);
    padding: 0 20px;
    background: var(--pna-accent);
    color: var(--pna-accent-text);
    font-weight: 600;
    transition: opacity var(--pna-dur-release) var(--pna-ease-out);
  }

  /* Opacity only: a transform would lift the block above the stretched link and swallow the tap. */
  section.lesson article.story:has(a:active) .open {
    opacity: 0.8;
    transition-duration: var(--pna-dur-press);
  }

  section.lesson .open .icon path {
    stroke: currentColor;
  }

  ol.brief-list {
    margin: 0;
    padding: 0;
    list-style: none;
    counter-reset: brief;
  }

  ol.brief-list li {
    counter-increment: brief;
    display: grid;
    grid-template-columns: 1.75rem 1fr;
    gap: var(--pna-gap-sm);
    align-items: center;
    border-bottom: 1px solid var(--pna-line);
    font-size: 0.9375rem;
  }

  /* The number is the list's, already said by a screen reader: shown, not read twice. */
  ol.brief-list li::before {
    content: counter(brief) / "";
    font-family: var(--pna-head);
    font-stretch: var(--pna-head-stretch);
    font-size: 1.15rem;
    font-weight: 800;
    color: var(--pna-spot);
  }

  ol.brief-list a {
    display: block;
    min-height: var(--pna-tap);
    padding: var(--pna-gap) 0;
    transition: opacity var(--pna-dur-release) var(--pna-ease-out);
  }

  ol.brief-list a:active {
    opacity: 0.65;
    transition-duration: var(--pna-dur-press);
  }

  ol.brief-list .brief-topic {
    display: block;
    font-size: 0.8125rem;
    color: var(--pna-text-dim);
  }

  ol.brief-list li.read a {
    color: var(--pna-text-dim);
  }
`;
