import { compileFeed, type FeedBatch, type FeedEntry } from "@pna/core";
import { css, html, LitElement } from "lit";
import { emit } from "../events.js";
import { formatCount, formatDateTimeExact } from "../format/labels.js";
import { routeHref } from "../routing/route.js";
import { baseCss } from "../styles/tokens.js";
import { newsCard, newsCardCss } from "./news-card.js";
import "../components/ui-chip.js";
import "../components/ui-notice.js";
import "../components/ui-task-status.js";
import "./pna-since.js";

/** "3 темы" */
const topicCount = (n: number): string => formatCount(n, ["тема", "темы", "тем"]);
/** "из 3 тем" */
const ofTopics = (n: number): string => formatCount(n, ["темы", "тем", "тем"]);

/**
 * The common feed: every topic gathered over one window, merged into one list
 * of cards, each naming its topic.
 *
 * Like a topic's news, the gathering being read belongs to the address: this
 * element asks for it (`feed-select`, "" for the newest) and for a new one
 * (`feed-request` with the moment to gather from), and shows what it is given.
 */
export class PnaFeedPanel extends LitElement {
  static override properties = {
    batches: { type: Array },
    topicTitles: { type: Object },
    since: { type: String },
    busy: { type: Boolean },
    running: { type: Number },
    total: { type: Number },
    startedAt: { type: String },
    error: { type: String },
    selected: { type: String },
  };

  /** Every feed gathering, newest first. */
  declare batches: readonly FeedBatch[];
  declare topicTitles: Readonly<Record<string, string>>;
  /** Where the next feed starts by default (ISO instant). */
  declare since: string;
  declare busy: boolean;
  /** Topics still being gathered, out of `total`. */
  declare running: number;
  declare total: number;
  declare startedAt: string;
  declare error: string;
  /** The gathering the user chose to read; "" means the newest. */
  declare selected: string;

  constructor() {
    super();
    this.batches = [];
    this.topicTitles = {};
    this.since = "";
    this.busy = false;
    this.running = 0;
    this.total = 0;
    this.startedAt = "";
    this.error = "";
    this.selected = "";
  }

  static override styles = [
    baseCss,
    newsCardCss,
    css`
      :host {
        display: block;
      }

      .history {
        margin-bottom: var(--pna-gap);
        padding-bottom: var(--pna-gap-sm);
        border-bottom: 1px solid var(--pna-border);
      }

      .history-label,
      .when {
        margin: 0 0 6px;
        font-size: 0.85rem;
        color: var(--pna-text-dim);
      }

      .history-items {
        display: flex;
        gap: 6px;
        overflow-x: auto;
        padding-bottom: 4px;
        scrollbar-width: none;
      }

      .history-items::-webkit-scrollbar {
        display: none;
      }
    `,
  ];

  private renderHistory(selectedId: string) {
    const batches = this.batches;
    if (batches.length < 2) return null;
    return html`
      <div class="history">
        <p class="history-label">Прошлые ленты — ${batches.length}</p>
        <div class="history-items">
          ${batches.map(
            (batch) => html`<ui-chip
              selectable
              ?selected=${batch.id === selectedId}
              @click=${() => emit<string>(this, "feed-select", batch.id === batches[0]?.id ? "" : batch.id)}
              >${formatDateTimeExact(batch.window.to)}</ui-chip
            >`,
          )}
        </div>
      </div>
    `;
  }

  private renderFeed(batch: FeedBatch) {
    const entries = compileFeed(batch.digests, this.topicTitles);
    return html`<section>
      <p class="when">
        С ${formatDateTimeExact(batch.window.from)} по ${formatDateTimeExact(batch.window.to)} ·
        ${topicCount(batch.digests.length)}
      </p>
      ${entries.length === 0
        ? html`<ui-notice tone="empty" message="За это время новостей не нашлось"></ui-notice>`
        : html`<div class="feed">
            ${entries.map((entry: FeedEntry, i) =>
              newsCard(
                entry.item,
                routeHref({ name: "article", digestId: entry.digestId, index: entry.index }),
                i === 0,
                entry.topicTitle,
              ),
            )}
          </div>`}
    </section>`;
  }

  override render() {
    const current = this.batches.find((b) => b.id === this.selected) ?? this.batches[0];
    // One element around everything: a child binding at the top of a template trips happy-dom.
    return html`<div class="panel">
      <pna-since
        .since=${this.since}
        ?busy=${this.busy}
        action="Собрать ленту"
        @since-request=${(e: CustomEvent<string>) => {
          e.stopPropagation();
          emit<string>(this, "feed-request", e.detail);
        }}
      ></pna-since>
      ${this.busy
        ? html`<ui-task-status
            label=${`Собираю ленту — осталось ${this.running} из ${ofTopics(this.total)}`}
            .since=${this.startedAt}
          ></ui-task-status>`
        : null}
      ${this.error ? html`<ui-notice tone="error" .message=${this.error}></ui-notice>` : null}
      ${this.renderHistory(current?.id ?? "")}
      ${current
        ? this.renderFeed(current)
        : this.busy
          ? null
          : html`<ui-notice
              tone="empty"
              message="Лента пуста. «Собрать ленту» соберёт новости по всем темам и сведёт их в одну."
            ></ui-notice>`}
    </div>`;
  }
}

customElements.define("pna-feed-panel", PnaFeedPanel);

declare global {
  interface HTMLElementTagNameMap {
    "pna-feed-panel": PnaFeedPanel;
  }
}
