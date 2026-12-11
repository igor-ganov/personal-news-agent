import { DIGEST_PERIODS, type Digest, type DigestPeriod } from "@pna/core";
import { css, html, LitElement } from "lit";
import { emit } from "../events.js";
import { formatDateTimeExact, PERIOD_LABEL, PERIOD_QUESTION } from "../format/labels.js";
import { baseCss } from "../styles/tokens.js";
import "../components/ui-button.js";
import "../components/ui-chip.js";
import "../components/ui-notice.js";
import "../components/ui-task-status.js";
import "./pna-digest-view.js";

/**
 * The news half of a topic: pick a period, read any digest ever collected for
 * it, or ask for a fresh one.
 *
 * The period and the chosen digest belong to the screen's address, not to this
 * element: it only asks for them (`digest-period`, `digest-select`) and shows
 * what it is given, so a reload or Back lands on the same digest. With no digest
 * chosen it shows the newest, which is how a freshly generated one appears.
 *
 * Each period keeps its own busy state, so a running weekly digest does not
 * lock the daily button.
 */
export class PnaDigestPanel extends LitElement {
  static override properties = {
    digests: { type: Object },
    busyPeriods: { type: Array },
    busySince: { type: Object },
    busySteps: { type: Object },
    error: { type: String },
    period: { type: String },
    selected: { type: String },
  };

  declare digests: Readonly<Partial<Record<DigestPeriod, readonly Digest[]>>>;
  declare busyPeriods: readonly DigestPeriod[];
  /** When each running digest started (ISO instant), for the timer. */
  declare busySince: Readonly<Partial<Record<DigestPeriod, string>>>;
  /** What each running digest is doing, current step first. */
  declare busySteps: Readonly<Partial<Record<DigestPeriod, readonly string[]>>>;
  declare error: string;
  declare period: DigestPeriod;
  /** The digest the user chose to read; "" means the newest, whichever that is. */
  declare selected: string;

  constructor() {
    super();
    this.digests = {};
    this.busyPeriods = [];
    this.busySince = {};
    this.busySteps = {};
    this.error = "";
    this.period = "day";
    this.selected = "";
  }

  static override styles = [
    baseCss,
    css`
      :host {
        display: block;
      }

      .periods {
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
        margin-bottom: var(--pna-gap);
      }

      .ask {
        margin-bottom: var(--pna-gap);
      }

      .ask ui-button {
        width: 100%;
      }

      .history {
        margin-bottom: var(--pna-gap);
        padding-bottom: var(--pna-gap-sm);
        border-bottom: 1px solid var(--pna-border);
      }

      .history-label {
        margin: 0 0 6px;
        font-size: 0.95rem;
        font-style: italic;
        font-weight: 600;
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

  private historyOf(period: DigestPeriod): readonly Digest[] {
    return this.digests[period] ?? [];
  }

  private renderHistory(history: readonly Digest[], selectedId: string) {
    if (history.length < 2) return null;
    return html`
      <div class="history">
        <p class="history-label">История — ${history.length}</p>
        <div class="history-items">
          ${history.map(
            (digest) => html`
              <ui-chip
                selectable
                ?selected=${digest.id === selectedId}
                @click=${() => emit<string>(this, "digest-select", digest.id === history[0]?.id ? "" : digest.id)}
                >${formatDateTimeExact(digest.generatedAt)}</ui-chip
              >
            `,
          )}
        </div>
      </div>
    `;
  }

  override render() {
    const history = this.historyOf(this.period);
    // A choice that is gone (pruned, or from another device's history) falls back to the newest.
    const current = history.find((d) => d.id === this.selected) ?? history[0];
    const selectedId = current?.id ?? "";
    const busy = this.busyPeriods.includes(this.period);

    return html`
      <div class="panel">
        <div class="periods">
          ${DIGEST_PERIODS.map(
            (period) => html`
              <ui-chip
                selectable
                ?selected=${this.period === period}
                @click=${() => emit<DigestPeriod>(this, "digest-period", period)}
                >${PERIOD_LABEL[period]}</ui-chip
              >
            `,
          )}
        </div>

        <div class="ask">
          <ui-button
            variant="primary"
            ?busy=${busy}
            @click=${() => emit<DigestPeriod>(this, "digest-request", this.period)}
          >
            ${busy ? "Собираю…" : PERIOD_QUESTION[this.period]}
          </ui-button>
        </div>

        ${busy
          ? html`<ui-task-status
              label="Собираю дайджест"
              .since=${this.busySince[this.period] ?? ""}
              .steps=${this.busySteps[this.period] ?? []}
            ></ui-task-status>`
          : null}
        ${this.error ? html`<ui-notice tone="error" .message=${this.error}></ui-notice>` : null}
        ${this.renderHistory(history, selectedId)}
        ${current
          ? html`<pna-digest-view .digest=${current}></pna-digest-view>`
          : busy
            ? null
            : html`<ui-notice
                tone="empty"
                message="Пока пусто. Соберётся на сервере — приложение можно закрыть."
              ></ui-notice>`}
      </div>
    `;
  }
}

customElements.define("pna-digest-panel", PnaDigestPanel);

declare global {
  interface HTMLElementTagNameMap {
    "pna-digest-panel": PnaDigestPanel;
  }
}
