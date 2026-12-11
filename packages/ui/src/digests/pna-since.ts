import { css, html, LitElement } from "lit";
import { emit } from "../events.js";
import { formatDateTimeExact } from "../format/labels.js";
import { fromLocalInput, toLocalInput } from "../format/local-time.js";
import { baseCss } from "../styles/tokens.js";
import "../components/ui-button.js";
import "../components/ui-field.js";

/**
 * "Новости с": the moment news is gathered from, and the button that gathers it.
 *
 * The moment is set for the user — where the last gathering ended — and can be
 * moved by hand for one request; after the request the next automatic moment
 * takes over again. Emits `since-request` with the chosen instant.
 */
export class PnaSince extends LitElement {
  static override properties = {
    since: { type: String },
    busy: { type: Boolean },
    action: { type: String },
    _picked: { state: true },
  };

  /** The automatic moment (ISO instant). */
  declare since: string;
  declare busy: boolean;
  /** What the button says. */
  declare action: string;
  /** A moment typed by hand, as the field holds it; "" while the automatic one applies. */
  declare _picked: string;

  constructor() {
    super();
    this.since = "";
    this.busy = false;
    this.action = "Собрать новости";
    this._picked = "";
  }

  static override styles = [
    baseCss,
    css`
      :host {
        display: block;
        margin-bottom: var(--pna-gap);
      }

      .auto {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin: 4px 0 var(--pna-gap-sm);
        font-size: 0.85rem;
        color: var(--pna-text-dim);
      }

      .go {
        width: 100%;
      }
    `,
  ];

  private request(): void {
    const picked = fromLocalInput(this._picked);
    emit<string>(this, "since-request", picked || this.since);
    this._picked = "";
  }

  override render() {
    const manual = this._picked !== "";
    return html`
      <ui-field
        label="Новости с"
        input-type="datetime-local"
        .value=${manual ? this._picked : toLocalInput(this.since)}
        @field-input=${(e: CustomEvent<string>) => {
          this._picked = e.detail === toLocalInput(this.since) ? "" : e.detail;
        }}
      ></ui-field>
      <div class="auto">
        <span
          >${manual
            ? "Задано вручную на этот раз"
            : `С последнего сбора — ${formatDateTimeExact(this.since)}`}</span
        >
        ${manual
          ? html`<ui-button size="sm" variant="ghost" @click=${() => (this._picked = "")}
              >Вернуть авто</ui-button
            >`
          : null}
      </div>
      <ui-button class="go" variant="primary" ?busy=${this.busy} @click=${() => this.request()}>
        ${this.busy ? "Собираю…" : this.action}
      </ui-button>
    `;
  }
}

customElements.define("pna-since", PnaSince);

declare global {
  interface HTMLElementTagNameMap {
    "pna-since": PnaSince;
  }
}
