import type { RecapEntry, RecapStatus } from "@pna/core";
import { css, html, LitElement, nothing, type TemplateResult } from "lit";
import { QUEUED_STEP } from "../format/progress.js";
import { routeHref } from "../routing/route.js";
import { pageCss, pressCss } from "../styles/page.js";
import { baseCss } from "../styles/tokens.js";
import "../components/ui-notice.js";

/*
 * The wording below is the app's UI copy, Russian by design; code and comments
 * stay English.
 */

type Pending = Exclude<RecapStatus, "ready">;

/** What a topic whose recap is not written yet says about it, in one line. */
export const RECAP_PENDING: Readonly<Record<Pending, string>> = {
  writing: "Пишется сейчас…",
  queued: "В очереди",
  failed: "Не вышло — попробуем снова завтра",
};

/** RA-2: with no topic in the feed the server has nothing to recap. */
export const NO_RECAP_TOPICS =
  "Итоги пишутся по темам, которые показываются в ленте. Включите «В ленте» в настройках темы — и итоги появятся здесь";

/** Written recaps first, then the one being written, then those waiting. */
const ORDER: Readonly<Record<RecapStatus, number>> = { ready: 0, writing: 1, failed: 2, queued: 3 };

const inOrder = (entries: readonly RecapEntry[]): RecapEntry[] =>
  [...entries].sort((a, b) => ORDER[a.status] - ORDER[b.status]);

let lists = 0;

/**
 * RA-2: every topic's recap of the year. A written one is a card that opens
 * it; one not written yet says in one calm line where it stands. Each topic is
 * a heading, so a screen reader can jump between them. Presentational: the
 * screen loads the entries.
 */
export class PnaRecapList extends LitElement {
  static override properties = {
    year: { type: Number },
    entries: { type: Array },
    loading: { type: Boolean },
    error: { type: String },
  };

  declare year: number;
  declare entries: readonly RecapEntry[];
  declare loading: boolean;
  declare error: string;

  private readonly idBase = `recap-${(lists += 1)}`;

  constructor() {
    super();
    this.year = 0;
    this.entries = [];
    this.loading = false;
    this.error = "";
  }

  static override styles = [
    baseCss,
    pageCss,
    pressCss,
    css`
      :host {
        display: block;
      }

      .intro {
        margin: 0 0 var(--pna-gap-sm);
        font-size: 0.9375rem;
        line-height: 1.45;
        color: var(--pna-text-dim);
      }

      .count,
      .note {
        margin: 0;
        font-size: 0.8125rem;
        line-height: 1.4;
        color: var(--pna-text-dim);
      }

      ul {
        margin: var(--pna-gap-sm) 0 0;
        border-top: 2px solid var(--pna-rule);
        padding: 0;
        list-style: none;
      }

      li {
        border-bottom: 1px solid var(--pna-line);
      }

      /* The topic is the kicker over the recap's headline, set in the text face. */
      h2 {
        margin: 0;
        font-family: var(--pna-font);
        font-stretch: normal;
        font-size: 0.8125rem;
        font-weight: 650;
        line-height: 1.3;
        color: var(--pna-text-dim);
      }

      a.recap {
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-height: 48px;
        padding: var(--pna-gap) 0;
        color: var(--pna-text);
        text-decoration: none;
      }

      a.recap:focus-visible {
        outline: 2px solid var(--pna-text);
        outline-offset: -2px;
      }

      .title {
        font-family: var(--pna-head);
        font-stretch: var(--pna-head-stretch);
        font-size: 1.35rem;
        font-weight: 800;
        line-height: 1.15;
        text-wrap: balance;
        overflow-wrap: anywhere;
      }

      a.recap:hover .title {
        text-decoration: underline;
        text-underline-offset: 4px;
      }

      .gist {
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 3;
        overflow: hidden;
        font-size: 0.9375rem;
        line-height: 1.45;
        color: var(--pna-text-dim);
      }

      li.pending {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        justify-content: space-between;
        column-gap: var(--pna-gap);
        min-height: 48px;
        padding: var(--pna-gap-sm) 0;
      }

      li.pending h2 {
        font-size: 0.9375rem;
      }

      .state {
        font-size: 0.8125rem;
        color: var(--pna-text-dim);
      }
    `,
  ];

  private renderReady(entry: RecapEntry, index: number): TemplateResult {
    const id = `${this.idBase}-${index}`;
    return html`<li>
      <a
        class="recap press"
        href=${routeHref({ name: "recap", topicId: entry.topicId, year: entry.year })}
        aria-labelledby=${`${id}-title`}
        aria-describedby=${`${id}-topic ${id}-gist`}
      >
        <h2 id=${`${id}-topic`}>${entry.topicTitle}</h2>
        <span class="title" id=${`${id}-title`}>${entry.title}</span>
        <span class="gist" id=${`${id}-gist`}>${entry.gist}</span>
      </a>
    </li>`;
  }

  private renderPending(entry: RecapEntry, status: Pending): TemplateResult {
    return html`<li class="pending">
      <h2>${entry.topicTitle}</h2>
      <span class="state">${RECAP_PENDING[status]}</span>
    </li>`;
  }

  private renderEntry(entry: RecapEntry, index: number): TemplateResult {
    return entry.status === "ready" ? this.renderReady(entry, index) : this.renderPending(entry, entry.status);
  }

  private renderEmpty(): TemplateResult {
    if (this.error) return html`<ui-notice tone="error" .message=${this.error}></ui-notice>`;
    if (this.loading) return html`<ui-notice tone="info" message="Загружаем итоги…"></ui-notice>`;
    return html`<ui-notice tone="empty" .message=${NO_RECAP_TOPICS}></ui-notice>`;
  }

  /*
   * Bindings stay inside elements: happy-dom 15 drops a Lit marker that follows
   * a closing </p> at the top of a template.
   */
  private renderEntries(): TemplateResult {
    const ready = this.entries.filter((entry) => entry.status === "ready").length;
    const waiting = this.entries.some((entry) => entry.status === "queued");
    return html`<div>
        <p class="count" role="status">Готово ${ready} из ${this.entries.length}</p>
        ${waiting ? html`<p class="note">${QUEUED_STEP}</p>` : nothing}
      </div>
      <ul>
        ${inOrder(this.entries).map((entry, i) => this.renderEntry(entry, i))}
      </ul>`;
  }

  override render() {
    const listed = this.entries.length > 0;
    return html`<p class="intro">Что произошло за год в ваших темах и что дальше.</p>
      <div>
        ${listed && this.error ? html`<ui-notice tone="error" .message=${this.error}></ui-notice>` : nothing}
        ${listed ? this.renderEntries() : this.renderEmpty()}
      </div>`;
  }
}

customElements.define("pna-recap-list", PnaRecapList);

declare global {
  interface HTMLElementTagNameMap {
    "pna-recap-list": PnaRecapList;
  }
}
