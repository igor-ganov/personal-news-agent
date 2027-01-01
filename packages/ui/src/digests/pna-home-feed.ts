import { interleaveFeed, type FeedItem, type FeedStatus, type TopicId } from "@pna/core";
import { css, html, LitElement, nothing, type PropertyValues, type TemplateResult } from "lit";
import { emit } from "../events.js";
import { formatCount, formatDate } from "../format/labels.js";
import { routeHref, type FeedKindFilter, type FeedRoute } from "../routing/route.js";
import { drawnIcon, iconCss } from "../sketch/icons.js";
import { baseCss } from "../styles/tokens.js";
import { emptyFeedReason, feedCardView, feedStatusLine, NO_FEED_TOPICS } from "./feed-item.js";
import { card, newsCardCss } from "./news-card.js";
import "../components/ui-button.js";
import "../components/ui-chip.js";
import "../components/ui-field.js";
import "../components/ui-notice.js";

/** Every filter of the feed; the same fields its address carries. */
export type FeedFilter = Omit<FeedRoute, "name">;

export interface FeedTopicOption {
  readonly id: TopicId;
  readonly title: string;
}

/* The wording below is the app's UI copy, Russian by design. */
const KINDS: readonly (readonly [FeedKindFilter, string])[] = [
  ["all", "Все"],
  ["news", "Новости"],
  ["learning", "Учёба"],
];

const ALL_TOPICS = "";

/** A filter with the unset fields left out, as the address writes it. */
const filterOf = (kind: FeedKindFilter, topic: TopicId | undefined, since: string): FeedFilter => ({
  kind,
  ...(topic ? { topic } : {}),
  ...(since ? { since } : {}),
});

const countLine = (n: number): string => `В ленте ${formatCount(n, ["запись", "записи", "записей"])}`;

/**
 * FD-6…FD-8: the home feed. News and learning interleaved, newest run first,
 * under a line saying when the feed was built and when the next run comes.
 *
 * Presentational: it shows the items and filters it is given and announces
 * `feed-filter` (the whole new filter) and `feed-refresh`; the screen puts the
 * filter into the address and asks the server.
 */
export class PnaHomeFeed extends LitElement {
  static override properties = {
    items: { type: Array },
    status: { type: Object },
    topics: { type: Array },
    kind: { type: String },
    topic: { type: String },
    since: { type: String },
    loading: { type: Boolean },
    error: { type: String },
    now: { type: String },
    noTopics: { type: Boolean },
    controlsOnly: { type: Boolean, attribute: "controls-only" },
    _expanded: { state: true },
  };

  /** What the server answered for these filters, newest first. */
  declare items: readonly FeedItem[];
  declare status: FeedStatus | undefined;
  /** The root topics a reader can narrow the feed to. */
  declare topics: readonly FeedTopicOption[];
  declare kind: FeedKindFilter;
  /** "" means every topic. */
  declare topic: string;
  /** `YYYY-MM-DD`; "" means from the start. */
  declare since: string;
  declare loading: boolean;
  declare error: string;
  /** The moment the status is worded against (ISO); "" means the device's clock. */
  declare now: string;
  /** No root topic is in the feed: the empty feed says so instead of promising a run. */
  declare noTopics: boolean;
  /** Only the kind chips and the filters: the edition's archive carries them (ED-11). */
  declare controlsOnly: boolean;
  /** The reader opened the filters; only the reader closes them again. */
  private declare _expanded: boolean;

  constructor() {
    super();
    this.items = [];
    this.status = undefined;
    this.topics = [];
    this.kind = "all";
    this.topic = "";
    this.since = "";
    this.loading = false;
    this.error = "";
    this.now = "";
    this.noTopics = false;
    this.controlsOnly = false;
    this._expanded = false;
  }

  static override styles = [
    baseCss,
    iconCss,
    newsCardCss,
    css`
      :host {
        display: block;
      }

      .schedule {
        display: flex;
        align-items: center;
        gap: var(--pna-gap-sm);
      }

      .status {
        flex: 1;
        min-width: 0;
        margin: 0;
        font-size: 0.85rem;
        line-height: 1.35;
        color: var(--pna-text-dim);
      }

      fieldset {
        margin: 0;
        padding: 0;
        border: none;
      }

      /* The kind chips and the folded filters share one row, so the first card starts high. */
      .controls {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        column-gap: var(--pna-gap-sm);
        margin-top: 4px;
        border-bottom: 1px solid var(--pna-line);
      }

      .kinds {
        display: flex;
        gap: 2px;
      }

      details {
        flex: 1 1 auto;
      }

      details[open] {
        flex-basis: 100%;
      }

      summary {
        display: flex;
        align-items: center;
        gap: var(--pna-gap-sm);
        min-height: var(--pna-tap);
        cursor: pointer;
        list-style: none;
      }

      summary::-webkit-details-marker {
        display: none;
      }

      summary:focus-visible {
        outline: 2px solid var(--pna-text);
        outline-offset: 2px;
      }

      details[open] summary .icon {
        transform: rotate(90deg);
      }

      summary .holds {
        flex: 1;
        min-width: 0;
        font-size: 0.9rem;
        color: var(--pna-text-dim);
      }

      summary .holds.active {
        color: var(--pna-text);
        font-weight: 600;
      }

      .filters {
        display: flex;
        flex-direction: column;
        gap: var(--pna-gap);
        padding-bottom: var(--pna-gap);
      }

      label.select {
        display: block;
        font-size: 0.85rem;
        color: var(--pna-text-dim);
      }

      select {
        display: block;
        width: 100%;
        min-height: var(--pna-tap);
        margin-top: 4px;
        padding: 8px 2px;
        border: none;
        border-bottom: 1.5px solid var(--pna-text-dim);
        border-radius: 0;
        background: transparent;
        color: var(--pna-text);
        font: inherit;
      }

      select:focus-visible {
        outline: 2px solid transparent;
        border-bottom-color: var(--pna-text);
        box-shadow: 0 1.5px 0 var(--pna-text);
      }

      ul.cards {
        margin: 0;
        padding: 0;
        list-style: none;
      }

      ui-notice {
        margin-top: var(--pna-gap);
      }

      /* MO-7: the shape of an edition while the first page loads, with a soft sweep. */
      .skeleton {
        padding-top: var(--pna-gap);
      }

      .skeleton .bone {
        position: relative;
        display: block;
        height: 0.9rem;
        margin: 0 0 var(--pna-gap-sm);
        background: var(--pna-surface-2);
        overflow: hidden;
      }

      .skeleton .bone::after {
        content: "";
        position: absolute;
        inset: 0;
        background: linear-gradient(90deg, transparent, var(--pna-bg), transparent);
        transform: translateX(-100%);
        animation: sweep 1.4s linear 4;
      }

      .skeleton .mast {
        height: 2.4rem;
        width: 70%;
        margin: var(--pna-gap) auto var(--pna-gap);
      }

      .skeleton .rule {
        height: 3px;
        margin-bottom: var(--pna-gap-lg);
        border-bottom: 3px double var(--pna-line);
        background: none;
      }

      .skeleton .story {
        padding: var(--pna-gap) 0;
        border-bottom: 1px solid var(--pna-line);
      }

      .skeleton .head {
        height: 1.3rem;
        width: 85%;
      }

      .skeleton .short {
        width: 40%;
      }

      @keyframes sweep {
        to {
          transform: translateX(100%);
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .skeleton .bone::after {
          animation: none;
          display: none;
        }
      }
    `,
  ];

  /** Filters that arrive set (a link, a reload) open the panel, which then stays open until the reader folds it. */
  override willUpdate(changed: PropertyValues<this>): void {
    if ((changed.has("topic") || changed.has("since")) && (this.topic !== "" || this.since !== "")) this._expanded = true;
  }

  private clock(): Date {
    return this.now ? new Date(this.now) : new Date();
  }

  private filtered(): boolean {
    return this.kind !== "all" || this.topic !== "" || this.since !== "";
  }

  /** Puts the focus on «Все» once a reset removed the control that had it. */
  private async focusAll(): Promise<void> {
    await this.updateComplete;
    this.renderRoot.querySelector("ui-chip")?.shadowRoot?.querySelector("button")?.focus();
  }

  private reset(): void {
    emit<FeedFilter>(this, "feed-filter", { kind: "all" });
    void this.focusAll();
  }

  private change(patch: Partial<{ kind: FeedKindFilter; topic: string; since: string }>): void {
    const next = { kind: this.kind, topic: this.topic, since: this.since, ...patch };
    // The topic is read back from the offered options, so only a real root topic's id gets through.
    const topic = this.topics.find((one) => one.id === next.topic)?.id;
    emit<FeedFilter>(this, "feed-filter", filterOf(next.kind, topic, next.since));
  }

  private renderSchedule(): TemplateResult {
    const pending = (this.status?.pending ?? "none") !== "none";
    return html`<div class="schedule">
      <p class="status" role="status">${this.status ? feedStatusLine(this.status, this.clock()) : ""}</p>
      <ui-button
        class="refresh"
        size="sm"
        ?unavailable=${pending || !this.status}
        @click=${() => emit(this, "feed-refresh", undefined)}
        >Обновить</ui-button
      >
    </div>`;
  }

  private renderKinds(): TemplateResult {
    return html`<fieldset class="kinds">
      <legend class="visually-hidden">Что показывать</legend>
      ${KINDS.map(
        ([kind, label]) =>
          html`<ui-chip selectable ?selected=${this.kind === kind} @click=${() => this.change({ kind })}
            >${label}</ui-chip
          >`,
      )}
    </fieldset>`;
  }

  /** What the folded filters hold, readable without opening them. */
  private holds(): string {
    const topic = this.topics.find((one) => one.id === this.topic)?.title ?? "Все темы";
    return [topic, this.since ? `с ${formatDate(this.since)}` : ""].filter(Boolean).join(" · ");
  }

  private renderFilters(): TemplateResult {
    const narrowed = this.topic !== "" || this.since !== "";
    return html`<details
      ?open=${this._expanded}
      @toggle=${(e: Event) => {
        this._expanded = e.currentTarget instanceof HTMLDetailsElement && e.currentTarget.open;
      }}
    >
      <summary>
        ${drawnIcon("closed")}
        <span>Фильтры</span>
        ${narrowed || this._expanded ? html`<span class="holds ${narrowed ? "active" : ""}">${this.holds()}</span>` : nothing}
      </summary>
      <div class="filters">
        <label class="select"
          >Тема
          <select @change=${(e: Event) => this.change({ topic: e.target instanceof HTMLSelectElement ? e.target.value : ALL_TOPICS })}>
            <option value=${ALL_TOPICS} ?selected=${this.topic === ""}>Все темы</option>
            ${this.topics.map(
              (one) => html`<option value=${one.id} ?selected=${one.id === this.topic}>${one.title}</option>`,
            )}
          </select>
        </label>
        <ui-field
          class="since"
          label="С даты"
          input-type="date"
          .value=${this.since}
          @field-change=${(e: CustomEvent<string>) => this.change({ since: e.detail })}
        ></ui-field>
        <ui-button
          class="reset"
          variant="ghost"
          size="sm"
          ?unavailable=${!narrowed}
          @click=${() => this.change({ topic: "", since: "" })}
          >Сбросить тему и дату</ui-button
        >
      </div>
    </details>`;
  }


  private renderSkeleton(): TemplateResult {
    const story = html`<div class="story">
      <span class="bone short"></span><span class="bone head"></span><span class="bone"></span>
    </div>`;
    return html`<div class="skeleton" aria-hidden="true">
      <span class="bone mast"></span><span class="bone rule"></span>${story}${story}${story}${story}
    </div>`;
  }

  private renderEmpty(): TemplateResult | typeof nothing {
    if (this.error) return html`<ui-notice tone="error" .message=${this.error}></ui-notice>`;
    if (this.loading && !this.filtered()) return this.renderSkeleton();
    if (this.loading) return html`<ui-notice tone="info" message="Загружаем ленту…"></ui-notice>`;
    if (this.filtered())
      return html`<ui-notice tone="empty" message="Под эти фильтры ничего нет"
        ><span slot="actions"
          ><ui-button class="reset-all" variant="ghost" size="sm" @click=${() => this.reset()}
            >Сбросить фильтры</ui-button
          ></span
        ></ui-notice
      >`;
    if (this.noTopics) return html`<ui-notice tone="empty" message=${NO_FEED_TOPICS}></ui-notice>`;
    return this.status
      ? html`<ui-notice tone="empty" .message=${emptyFeedReason(this.status, this.clock())}></ui-notice>`
      : nothing;
  }

  private renderCards(items: readonly FeedItem[]): TemplateResult {
    return html`<ul class="cards">
      ${items.map(
        (item, i) =>
          html`<li>${card(feedCardView(item), routeHref({ name: "feed-item", itemId: item.id }), i === 0)}</li>`,
      )}
    </ul>`;
  }

  override render() {
    if (this.controlsOnly) return html`<div class="controls">${this.renderKinds()} ${this.renderFilters()}</div>`;
    const items = interleaveFeed(this.items);
    return html`<section aria-label="Лента">
      ${this.renderSchedule()}
      <div class="controls">${this.renderKinds()} ${this.renderFilters()}</div>
      <p class="visually-hidden" role="status">
        ${this.loading && !this.filtered() ? "Загружаем выпуск…" : this.loading || this.error || !this.status ? "" : countLine(items.length)}
      </p>
      ${this.error && items.length > 0 ? html`<ui-notice tone="error" .message=${this.error}></ui-notice>` : nothing}
      ${items.length > 0 ? this.renderCards(items) : this.renderEmpty()}
    </section>`;
  }
}

customElements.define("pna-home-feed", PnaHomeFeed);

declare global {
  interface HTMLElementTagNameMap {
    "pna-home-feed": PnaHomeFeed;
  }
}
