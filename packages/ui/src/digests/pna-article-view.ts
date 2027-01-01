import type { ArticleBlock, DigestItem, FeedSource } from "@pna/core";
import { css, html, LitElement, nothing, type TemplateResult } from "lit";
import { drawnIcon, iconCss } from "../sketch/icons.js";
import { baseCss } from "../styles/tokens.js";
import { kicker } from "./pna-digest-view.js";
import "../components/ui-poster.js";

/** How each kind of block reads; the first paragraph is the lead. */
const renderBlock = (block: ArticleBlock, lead: boolean): TemplateResult => {
  switch (block.kind) {
    case "paragraph":
      return html`<p class=${lead ? "lead" : ""}>${block.text}</p>`;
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

  constructor() {
    super();
    this.kind = "";
    this.concepts = [];
    this.buildsOn = [];
    this.sources = [];
    this.byline = "";
  }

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
        margin: 0 0 var(--pna-gap-sm);
        font-size: 1.55rem;
        line-height: 1.2;
        text-wrap: balance;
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

  /* The wording is the app's UI copy, Russian by design. */
  private renderLearning(): TemplateResult | typeof nothing {
    const line = (what: string, values: readonly string[]): TemplateResult | typeof nothing =>
      values.length > 0 ? html`<p><span class="what">${what}:</span> ${values.join(", ")}</p>` : nothing;
    return this.concepts.length + this.buildsOn.length > 0
      ? html`<div class="learning">${line("Чему учит", this.concepts)} ${line("Опирается на", this.buildsOn)}</div>`
      : nothing;
  }

  private renderSources(): TemplateResult | typeof nothing {
    return this.sources.length > 0
      ? html`<section class="sources" aria-labelledby="sources-heading">
          <h2 id="sources-heading">Источники подборки</h2>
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

    return html`<article>
      ${item.imageUrl ? html`<ui-poster src=${item.imageUrl} label=${item.sourceTitle}></ui-poster>` : nothing}
      ${this.kind ? html`<p class="kind">${this.kind}</p>` : nothing}
      <p class="byline">${this.byline || kicker(item)}</p>
      <h1>${item.title}</h1>
      ${item.summary ? html`<p class="standfirst">${item.summary}</p>` : nothing}
      ${item.relevance
        ? html`<aside class="why"><span class="tag">Почему это вам</span>${item.relevance}</aside>`
        : nothing}
      ${this.renderLearning()}
      ${blocks.length > 0
        ? html`<div class="body">${blocks.map((block, i) => renderBlock(block, i === lead))}</div>`
        : html`<p class="missing">Полный текст появится в выпусках, собранных после обновления.</p>`}
      ${this.renderSources()}
      ${item.url
        ? html`<a class="source" href=${item.url} target="_blank" rel="noopener noreferrer"
            >Открыть первоисточник${item.sourceTitle ? ` · ${item.sourceTitle}` : ""}</a
          >`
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
