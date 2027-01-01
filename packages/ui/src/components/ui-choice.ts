import { css, html, LitElement, nothing } from "lit";
import { emit } from "../events.js";
import { drawnCss, drawnOval, nextSeed } from "../sketch/drawn.js";
import { baseCss } from "../styles/tokens.js";

export interface ChoiceOption {
  readonly value: string;
  readonly label: string;
}

/**
 * One choice of several, as radios drawn by hand: a pencil ring and a dot.
 * Like `ui-check`, the native radios stay in place, transparent over each row,
 * and all of them live in this one shadow root, so the browser groups them:
 * arrow keys move the choice and a screen reader says "1 of 4".
 */
export class UiChoice extends LitElement {
  static override properties = {
    legend: { type: String },
    name: { type: String },
    value: { type: String },
    options: { type: Array },
  };

  declare legend: string;
  /** The radios' group name, unique within this root. */
  declare name: string;
  declare value: string;
  declare options: readonly ChoiceOption[];

  private readonly seed = nextSeed();

  constructor() {
    super();
    this.legend = "";
    this.name = "choice";
    this.value = "";
    this.options = [];
  }

  static override styles = [
    baseCss,
    drawnCss,
    css`
      :host {
        display: block;
      }

      fieldset {
        margin: 0;
        padding: 0;
        border: none;
      }

      legend {
        padding: 0 0 4px;
        font-size: 0.85rem;
        color: var(--pna-text-dim);
      }

      label {
        position: relative;
        display: flex;
        align-items: center;
        gap: var(--pna-gap-sm);
        min-height: var(--pna-tap);
        cursor: pointer;
        /* The sticky save bar of a form never hides the focused row. */
        scroll-margin-bottom: 80px;
      }

      input {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        margin: 0;
        opacity: 0;
        cursor: pointer;
      }

      .dot {
        position: relative;
        display: grid;
        place-items: center;
        flex: none;
        width: 26px;
        height: 26px;
        color: var(--pna-text);
      }

      .dot .oval {
        inset: 0;
        width: 100%;
        height: 100%;
      }

      .mark {
        width: 10px;
        height: 10px;
        border-radius: 50%;
        background: currentColor;
      }

      input:focus-visible + .dot {
        outline: 2px solid var(--pna-text);
        outline-offset: 3px;
        border-radius: 50%;
      }

      input:checked ~ .text {
        font-weight: 600;
      }
    `,
  ];

  private choose(value: string): void {
    this.value = value;
    emit<string>(this, "choice-change", value);
  }

  override render() {
    return html`<fieldset>
      <legend>${this.legend}</legend>
      ${this.options.map(
        (option) => html`<label>
          <input
            type="radio"
            name=${this.name}
            .value=${option.value}
            .checked=${option.value === this.value}
            @change=${() => this.choose(option.value)}
          />
          <span class="dot" aria-hidden="true"
            >${drawnOval(this.seed + option.value.length)}
            ${option.value === this.value ? html`<span class="mark"></span>` : nothing}</span
          >
          <span class="text">${option.label}</span>
        </label>`,
      )}
    </fieldset>`;
  }
}

customElements.define("ui-choice", UiChoice);

declare global {
  interface HTMLElementTagNameMap {
    "ui-choice": UiChoice;
  }
}
