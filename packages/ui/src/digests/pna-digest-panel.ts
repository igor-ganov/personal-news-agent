import type { Digest } from "@pna/core";
import { css, html, LitElement } from "lit";
import { emit } from "../events.js";
import { formatDateTimeExact } from "../format/labels.js";
import { baseCss } from "../styles/tokens.js";
import "../components/ui-button.js";
import "../components/ui-chip.js";
import "../components/ui-notice.js";
import "../components/ui-task-status.js";
import "./pna-digest-view.js";
import "./pna-since.js";

/**
 * The news half of a topic: gather the news since a moment, and read any digest
 * ever collected.
 *
 * The chosen digest belongs to the screen's address, not to this element: it
 * only asks for it (`digest-select`) and shows what it is given, so a reload or
 * Back lands on the same digest. With no digest chosen it shows the newest,
 * which is how a freshly gathered one appears. `digest-request` carries the
 * moment to gather from.
 */
export class PnaDigestPanel extends LitElement {
  static override properties = {
    digests: { type: Array },
    since: { type: String },
    busy: { type: Boolean },
    startedAt: { type: String },
    steps: { type: Array },
    error: { type: String },
    selected: { type: String },
  };

  /** Every digest of the topic, newest first. */
  declare digests: readonly Digest[];
  /** Where the next gathering starts by default (ISO instant). */
  declare since: string;
  declare busy: boolean;
  /** When the running gathering started (ISO instant), for the timer. */
  declare startedAt: string;
  /** What the running gathering is doing, current step first. */
  declare steps: readonly string[];
  declare error: string;
  /** The digest the user chose to read; "" means the newest, whichever that is. */
  declare selected: string;

  constructor() {
    super();
    this.digests = [];
    this.since = "";
    this.busy = false;
    this.startedAt = "";
    this.steps = [];
    this.error = "";
    this.selected = "";
  }

  static override styles = [
    baseCss,
    css`
      :host {
        display: block;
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
    const history = this.digests;
    // A choice that is gone (pruned, or from another device's history) falls back to the newest.
    const current = history.find((d) => d.id === this.selected) ?? history[0];
    const selectedId = current?.id ?? "";
    const busy = this.busy;

    return html`
      <div class="panel">
        <pna-since
          .since=${this.since}
          ?busy=${busy}
          @since-request=${(e: CustomEvent<string>) => {
            e.stopPropagation();
            emit<string>(this, "digest-request", e.detail);
          }}
        ></pna-since>

        ${busy
          ? html`<ui-task-status
              label="Собираю дайджест"
              .since=${this.startedAt}
              .steps=${this.steps}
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
