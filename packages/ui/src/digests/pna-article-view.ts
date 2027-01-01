import type { ArticleBlock, DigestItem, FeedSource, FeedTerm } from "@pna/core";
import { css, html, LitElement, nothing, type PropertyValues, type TemplateResult } from "lit";
import { emit } from "../events.js";
import { HEADLINE_PART, noteLine } from "./edition-story.js";
import { markTerms, type TermPart } from "./terms.js";
import "./pna-term-sheet.js";
import { drawnIcon, iconCss } from "../sketch/icons.js";
import { baseCss } from "../styles/tokens.js";
import { kicker } from "./pna-digest-view.js";
import "../components/ui-poster.js";

/** One stretch of a timeline: its label (a month) and what happened in it. */
export interface TimelineEntry {
  readonly label: string;
  readonly text: string;
}

/** ED-12: where the reader goes after this article of the edition. */
export interface NextInEdition {
  readonly href: string;
  /** «Дальше в выпуске · 2 из 14», or the way back to the end of the edition. */
  readonly label: string;
  /** The next item's headline; "" on the last article. */
  readonly title: string;
}

/** Opens the explainer of term `index` from a key press, as a button would. */
const onTermKey = (index: number, open: (index: number) => void) => (event: KeyboardEvent): void => {
  if (event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  open(index);
};

/** NT-5: a run of text with its terms as inline buttons that wrap like words. */
const renderParts = (parts: readonly TermPart[], open: (index: number) => void): unknown[] =>
  parts.map((part) =>
    part.kind === "text"
      ? part.text
      : html`<span
          class="term"
          role="button"
          tabindex="0"
          aria-haspopup="dialog"
          data-term=${part.index}
          @click=${() => open(part.index)}
          @keydown=${onTermKey(part.index, open)}
          >${part.text}</span
        >`,
  );

/** How each kind of block reads; the first paragraph is the lead; a paragraph may carry marked terms. */
const renderBlock = (block: ArticleBlock, lead: boolean, marked: unknown[] | undefined): TemplateResult => {
  switch (block.kind) {
    case "paragraph":
      return html`<p class=${lead ? "lead" : ""}>${marked ?? block.text}</p>`;
    case "heading":
      return html`<h2>${block.text}</h2>`;
    case "points":
      return html`<ul>
        ${block.items.map((entry) => html`<li>${drawnIcon("tick")}<span>${entry}</span></li>`)}
      </ul>`;
    case "quote":
      return html`<blockquote>
        <p>${block.text}</p>
        ${block.by ? html`<cite>${block.by}</cite>` : nothing}
      </blockquote>`;
    case "figure":
      return html`<div class="figure">
        <span class="value">${block.value}</span>
        <span class="what">${block.text}</span>
      </div>`;
  }
};

/**
 * One news item, read in full.
 *
 * It is laid out for reading on a phone rather than as a wall of text: the
 * poster and the gist first, so the point lands before the first scroll; a
 * lead paragraph; subheadings every few paragraphs; lists, quotes and the one
 * number that matters pulled out of the prose; why it matters for this reader
 * set apart; and the original page one tap away at the end.
 */
export class PnaArticleView extends LitElement {
  static override properties = {
    item: { type: Object },
    kind: { type: String },
    concepts: { type: Array },
    buildsOn: { type: Array },
    sources: { type: Array },
    byline: { type: String },
    timeline: { type: Array },
    sourcesHeading: { type: String },
    note: { type: String },
    terms: { type: Array },
    openTerm: { type: Number },
    next: { type: Object },
  };

  declare item: DigestItem;
  /** What kind of feed item this is, e.g. «Учёба · Психология»; "" for news. */
  declare kind: string;
  /** What a learning item teaches. */
  declare concepts: readonly string[];
  /** What it builds on that was learned before. */
  declare buildsOn: readonly string[];
  /** The pages a compilation was written from. */
  declare sources: readonly FeedSource[];
  /** The line above the title; "" means source, date and reading time of the item. */
  declare byline: string;
  /** A year recap's months, shown after the body; empty shows nothing. */
  declare timeline: readonly TimelineEntry[];
  /** The heading over the sources. */
  declare sourcesHeading: string;
  /** NT-4: why it matters to the reader; "" for none. */
  declare note: string;
  /** NT-5: hard words of the text, explained on request. */
  declare terms: readonly FeedTerm[];
  /** The term whose explainer is open, by its place in `terms`; -1 when none. */
  declare openTerm: number;
  /** ED-12: the next article of the edition, when read from one. */
  declare next: NextInEdition | undefined;

  constructor() {
    super();
    this.kind = "";
    this.concepts = [];
    this.buildsOn = [];
    this.sources = [];
    this.byline = "";
    this.timeline = [];
    this.sourcesHeading = "Источники подборки";
    this.note = "";
    this.terms = [];
    this.openTerm = -1;
    this.next = undefined;
  }

  /** The term whose explainer just closed, to hand the focus back to. */
  private closing = -1;

  override willUpdate(changed: PropertyValues<this>): void {
    const before = changed.get("openTerm");
    if (changed.has("openTerm") && typeof before === "number" && before >= 0 && this.openTerm < 0) this.closing = before;
  }

  override updated(): void {
    if (this.closing < 0) return;
    this.renderRoot.querySelector<HTMLElement>(`[data-term="${this.closing}"]`)?.focus({ preventScroll: true });
    this.closing = -1;
  }

  private readonly openTermAt = (index: number): void => emit(this, "term-open", index);

  static override styles = [
    baseCss,
    iconCss,
    css`
      :host {
        display: block;
      }

      article {
        max-width: 36em;
        margin: 0 auto;
      }

      ui-poster {
        margin-bottom: var(--pna-gap);
      }

      .byline {
        margin: 0 0 6px;
        font-size: 0.8rem;
        color: var(--pna-text-dim);
      }

      h1 {
        outline: none;
        margin: 0 0 var(--pna-gap-sm);
        font-size: 2.1rem;
        line-height: 1.08;
        text-wrap: balance;
      }

      /* NT-5: a term is marked with a highlighter and a dotted line; only ink text sits on the mark. */
      .term {
        color: var(--pna-text);
        background: linear-gradient(transparent 62%, var(--pna-mark) 62%);
        text-decoration: underline dotted var(--pna-note);
        text-decoration-thickness: 2px;
        text-underline-offset: 4px;
        cursor: pointer;
        -webkit-box-decoration-break: clone;
        box-decoration-break: clone;
        scroll-margin-top: 72px;
      }

      .term:focus-visible {
        outline: 2px solid var(--pna-text);
        outline-offset: 2px;
      }

      .note {
        display: flex;
        gap: 6px;
        align-items: baseline;
        margin: 0 0 var(--pna-gap);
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

      /* ED-12: the next article of the edition, one solid block at the end. */
      a.next {
        display: flex;
        align-items: center;
        gap: var(--pna-gap);
        min-height: 56px;
        margin-top: var(--pna-gap-lg);
        padding: var(--pna-gap) var(--pna-page);
        background: var(--pna-accent);
        color: var(--pna-accent-text);
        text-decoration: none;
        transition: transform var(--pna-dur-release) var(--pna-ease-out);
      }

      a.next:active {
        transform: scale(0.98);
        transition-duration: var(--pna-dur-press);
      }

      a.next:focus-visible {
        outline: 2px solid var(--pna-text);
        outline-offset: 3px;
      }

      a.next .where {
        display: block;
        font-size: 0.8125rem;
        opacity: 0.85;
      }

      a.next .what {
        display: block;
        font-family: var(--pna-head);
        font-stretch: var(--pna-head-stretch);
        font-size: 1.15rem;
        font-weight: 800;
        line-height: 1.2;
      }

      a.next .grow {
        flex: 1;
        min-width: 0;
      }

      a.next .icon path {
        stroke: currentColor;
      }

      .standfirst {
        margin: 0 0 var(--pna-gap);
        font-size: 1.1rem;
        line-height: 1.5;
        color: var(--pna-text-dim);
      }

      aside.why {
        margin: 0 0 var(--pna-gap-lg);
        padding: 2px 0 2px var(--pna-gap);
        border-left: 2px solid var(--pna-text);
        line-height: 1.5;
      }

      aside.why .tag {
        display: block;
        font-family: var(--pna-hand);
        font-size: 1.15rem;
        color: var(--pna-text-dim);
      }

      .body {
        font-size: 1.05rem;
        line-height: 1.65;
      }

      .body p {
        margin: 0 0 1em;
      }

      .body p.lead {
        font-size: 1.12rem;
        font-weight: 500;
      }

      .body h2 {
        margin: 1.6em 0 0.5em;
        font-size: 1.2rem;
        line-height: 1.3;
      }

      .body ul {
        margin: 0 0 1em;
        padding: 0;
        list-style: none;
      }

      .body li {
        display: grid;
        grid-template-columns: 22px 1fr;
        gap: 6px;
        margin-bottom: 0.4em;
      }

      .body li .icon {
        width: 20px;
        height: 20px;
        margin-top: 0.25em;
      }

      blockquote {
        margin: 1.4em 0;
        padding: 0 0 0 var(--pna-gap);
        border-left: 2px solid var(--pna-line);
      }

      blockquote p {
        margin: 0;
        font-size: 1.15rem;
        font-style: italic;
        line-height: 1.5;
      }

      blockquote cite {
        display: block;
        margin-top: 4px;
        font-size: 0.85rem;
        font-style: normal;
        color: var(--pna-text-dim);
      }

      .figure {
        display: flex;
        align-items: baseline;
        gap: var(--pna-gap);
        margin: 1.4em 0;
        padding: var(--pna-gap-sm) 0;
        border-top: 1px solid var(--pna-line);
        border-bottom: 1px solid var(--pna-line);
      }

      .figure .value {
        flex: none;
        font-family: var(--pna-hand);
        font-size: 2.4rem;
        line-height: 1;
      }

      .figure .what {
        font-size: 0.95rem;
        line-height: 1.4;
        color: var(--pna-text-dim);
      }

      .kind {
        margin: 0 0 4px;
        font-family: var(--pna-hand);
        font-size: 1.2rem;
      }

      .learning {
        margin: 0 0 var(--pna-gap);
        font-size: 0.95rem;
        line-height: 1.5;
      }

      .learning p {
        margin: 0 0 4px;
      }

      .learning .what {
        color: var(--pna-text-dim);
      }

      section.timeline h2 {
        margin: 1.6em 0 0.6em;
        font-size: 1.1rem;
      }

      section.timeline ol {
        margin: 0;
        padding: 0;
        list-style: none;
        border-left: 2px solid var(--pna-line);
      }

      section.timeline li {
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding: 0 0 var(--pna-gap) var(--pna-gap);
        font-size: 1.05rem;
        line-height: 1.55;
      }

      section.timeline li:last-child {
        padding-bottom: 0;
      }

      section.timeline .month {
        font-family: var(--pna-hand);
        font-size: 1.15rem;
        line-height: 1.2;
      }

      section.sources h2 {
        margin: 1.6em 0 0.4em;
        font-size: 1.1rem;
      }

      section.sources ul {
        margin: 0;
        padding: 0;
        list-style: none;
      }

      section.sources a {
        display: inline-flex;
        align-items: center;
        min-height: var(--pna-tap);
        color: var(--pna-text);
        text-decoration: underline;
        text-underline-offset: 4px;
      }

      .missing {
        color: var(--pna-text-dim);
        font-size: 0.9rem;
      }

      a.source {
        display: inline-flex;
        align-items: center;
        min-height: var(--pna-tap);
        margin-top: var(--pna-gap);
        color: var(--pna-text);
        text-decoration: underline;
        text-underline-offset: 4px;
      }
    `,
  ];

  /** Moves focus to the article's title, so a screen reader starts there. */
  async focusTitle(): Promise<void> {
    await this.updateComplete;
    this.renderRoot.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
  }

  /* The wording is the app's UI copy, Russian by design. */
  private renderLearning(): TemplateResult | typeof nothing {
    const line = (what: string, values: readonly string[]): TemplateResult | typeof nothing =>
      values.length > 0 ? html`<p><span class="what">${what}:</span> ${values.join(", ")}</p>` : nothing;
    return this.concepts.length + this.buildsOn.length > 0
      ? html`<div class="learning">${line("Чему учит", this.concepts)} ${line("Опирается на", this.buildsOn)}</div>`
      : nothing;
  }

  private renderNext(): TemplateResult | typeof nothing {
    const next = this.next;
    if (!next) return nothing;
    return html`<a
      class="next"
      href=${next.href}
      @click=${(e: Event) => {
        // The next article takes this one's place in history: Back returns to the edition.
        e.preventDefault();
        emit(this, "article-next", next.href);
      }}
    >
      <span class="grow"
        ><span class="where">${next.label}</span>${next.title ? html`<span class="what">${next.title}</span>` : nothing}</span
      >
      ${drawnIcon("next")}
    </a>`;
  }

  private renderTimeline(): TemplateResult | typeof nothing {
    return this.timeline.length > 0
      ? html`<section class="timeline" aria-labelledby="timeline-heading">
          <h2 id="timeline-heading">Год по месяцам</h2>
          <ol>
            ${this.timeline.map((entry) => html`<li><span class="month">${entry.label}</span> <span>${entry.text}</span></li>`)}
          </ol>
        </section>`
      : nothing;
  }

  private renderSources(): TemplateResult | typeof nothing {
    return this.sources.length > 0
      ? html`<section class="sources" aria-labelledby="sources-heading">
          <h2 id="sources-heading">${this.sourcesHeading}</h2>
          <ul>
            ${this.sources.map(
              (source) =>
                html`<li>
                  <a href=${source.url} target="_blank" rel="noopener noreferrer">${source.title || source.url}</a>
                </li>`,
            )}
          </ul>
        </section>`
      : nothing;
  }

  override render() {
    const item = this.item;
    if (!item) return nothing;
    const blocks = item.article ?? [];
    const lead = blocks.findIndex((block) => block.kind === "paragraph");
    // First occurrence of each term across the article: the standfirst, then the paragraphs in order.
    const slots = [item.summary ?? "", ...blocks.map((block) => (block.kind === "paragraph" ? block.text : ""))];
    const marked = slots.reduce<{ taken: ReadonlySet<number>; parts: unknown[][] }>(
      (acc, text) => {
        const next = markTerms(text, this.terms, acc.taken);
        return { taken: next.taken, parts: [...acc.parts, renderParts(next.parts, this.openTermAt)] };
      },
      { taken: new Set(), parts: [] },
    ).parts;
    const [standfirst, ...bodyParts] = marked;
    const term = this.openTerm >= 0 ? this.terms[this.openTerm] : undefined;

    return html`<article>
      ${item.imageUrl ? html`<ui-poster src=${item.imageUrl} label=${item.sourceTitle}></ui-poster>` : nothing}
      ${this.kind ? html`<p class="kind">${this.kind}</p>` : nothing}
      <p class="byline">${this.byline || kicker(item)}</p>
      <h1 tabindex="-1" part=${HEADLINE_PART}>${item.title}</h1>
      ${item.summary ? html`<p class="standfirst">${standfirst}</p>` : nothing} ${noteLine(this.note)}
      ${item.relevance
        ? html`<aside class="why"><span class="tag">Почему это вам</span>${item.relevance}</aside>`
        : nothing}
      ${this.renderLearning()}
      ${blocks.length > 0
        ? html`<div class="body">${blocks.map((block, i) => renderBlock(block, i === lead, this.terms.length > 0 ? bodyParts[i] : undefined))}</div>`
        : html`<p class="missing">Полный текст появится в выпусках, собранных после обновления.</p>`}
      ${this.renderTimeline()} ${this.renderSources()}
      ${item.url
        ? html`<a class="source" href=${item.url} target="_blank" rel="noopener noreferrer"
            >Открыть первоисточник${item.sourceTitle ? ` · ${item.sourceTitle}` : ""}</a
          >`
        : nothing}
      ${this.renderNext()}
      ${this.terms.length > 0
        ? html`<pna-term-sheet .term=${term} @term-close=${() => emit(this, "term-close", undefined)}></pna-term-sheet>`
        : nothing}
    </article>`;
  }
}

customElements.define("pna-article-view", PnaArticleView);

declare global {
  interface HTMLElementTagNameMap {
    "pna-article-view": PnaArticleView;
  }
}
