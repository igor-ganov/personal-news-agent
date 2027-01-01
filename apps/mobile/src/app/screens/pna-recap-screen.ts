import { loadRecap, type RecapOpened } from "@pna/app";
import { baseCss, pageCss, RECAP_PENDING, recapReading } from "@pna/ui";
import { css, html, nothing, type PropertyValues } from "lit";
import { ConnectedElement } from "../context.js";
import { goBack } from "../router.js";
import { shownRecapId } from "./pna-recaps-screen.js";

/** How often an open recap still being written looks again. */
const PENDING_POLL_MS = 60_000;
import "@pna/ui";

/* The wording is the app's UI copy, Russian by design. */

/** RA-3: one topic's recap of a year (`#/recaps/<topicId>/<year>`); Back returns to the list. */
export class PnaRecapScreen extends ConnectedElement {
  static override properties = {
    topicId: { type: String },
    year: { type: Number },
    _opened: { state: true },
    _error: { state: true },
  };

  private poll: ReturnType<typeof setInterval> | undefined;

  declare topicId: string;
  declare year: number;
  private declare _opened: RecapOpened | undefined;
  private declare _error: string;

  constructor() {
    super();
    this.topicId = "";
    this.year = 0;
    this._opened = undefined;
    this._error = "";
  }

  static override styles = [
    baseCss,
    pageCss,
    css`
    :host {
      display: block;
    }

    .pending {
      margin: var(--pna-gap) 0;
      line-height: 1.5;
    }

    .pending .state {
      margin: 0 0 4px;
      font-family: var(--pna-head);
      font-stretch: var(--pna-head-stretch);
      font-size: 1.3rem;
      font-weight: 800;
    }

    .pending .detail {
      margin: 0;
      color: var(--pna-text-dim);
    }
  `,
  ];

  override connectedCallback(): void {
    super.connectedCallback();
    // A recap still being written shows up here by itself once the coworker delivers it.
    this.poll = setInterval(() => {
      if (this._opened?.entry && !this._opened.recap && globalThis.document?.visibilityState !== "hidden") void this.load(false);
    }, PENDING_POLL_MS);
  }

  override disconnectedCallback(): void {
    if (this.poll !== undefined) clearInterval(this.poll);
    super.disconnectedCallback();
  }

  override willUpdate(changed: PropertyValues<this>): void {
    if (!changed.has("topicId") && !changed.has("year")) return;
    this._opened = undefined;
    this._error = "";
    void this.load();
  }

  private async load(focus = true): Promise<void> {
    const address = { topicId: this.topicId, year: this.year };
    const id = shownRecapId(this.ctx, address.topicId, address.year);
    const opened = await loadRecap(this.ctx, { ...address, ...(id ? { id } : {}) });
    if (address.topicId !== this.topicId || address.year !== this.year) return;
    if (opened.ok) this._opened = opened.value;
    else this._error = opened.error.message;
    await this.updateComplete;
    if (!focus && !this._opened?.recap) return;
    // RA-4: a screen reader starts on the recap's title, or on the bar's when there is no recap yet.
    const article = this.renderRoot.querySelector("pna-article-view");
    void (article ? article.focusTitle() : this.renderRoot.querySelector("pna-app-bar")?.focusHeading());
  }

  private renderBody() {
    const recap = this._opened?.recap;
    if (recap) {
      const reading = recapReading(recap);
      return html`<pna-article-view
        .item=${reading.item}
        .kind=${reading.kind}
        .byline=${reading.byline}
        .timeline=${reading.timeline}
        .sources=${reading.sources}
        sourcesHeading="Источники"
      ></pna-article-view>`;
    }
    const entry = this._opened?.entry;
    if (entry && entry.status !== "ready")
      return html`<div class="pending">
        <p class="state">${entry.topicTitle}</p>
        <p class="detail">${RECAP_PENDING[entry.status]}</p>
      </div>`;
    if (this._error) return html`<ui-notice tone="error" .message=${this._error}></ui-notice>`;
    return html`<ui-notice tone="info" message="Открываем итоги…"></ui-notice>`;
  }

  override render() {
    const recap = this._opened?.recap;
    return html`
      <pna-app-bar
        heading=${`Итоги ${this.year} года`}
        .headingLevel=${recap ? 0 : 1}
        canGoBack
        @go-back=${() => goBack("#/recaps")}
      ></pna-app-bar>
      <main>
        <p class="visually-hidden" role="status">${recap ? "Итоги готовы" : ""}</p>
        ${this.renderBody() ?? nothing}
      </main>
    `;
  }
}

customElements.define("pna-recap-screen", PnaRecapScreen);

declare global {
  interface HTMLElementTagNameMap {
    "pna-recap-screen": PnaRecapScreen;
  }
}
