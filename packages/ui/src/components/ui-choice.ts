import { css, html, LitElement } from "lit";
import { emit } from "../events.js";
import { baseCss } from "../styles/tokens.js";

export interface ChoiceOption {
  readonly value: string;
  readonly label: string;
}

/**
 * One choice of several, marked as a paper marks its current section: the
 * chosen word in bold over a 2px ink rule that grows in, like `ui-chip`.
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

  constructor() {
    super();
    this.legend = "";
    this.name = "choice";
    this.value = "";
    this.options = [];
  }

  static override styles = [
    baseCss,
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
        font-size: 0.8125rem;
        color: var(--pna-text-dim);
      }

      label {
        position: relative;
        display: flex;
        align-items: center;
        min-height: 48px;
        color: var(--pna-text-dim);
        border-bottom: 1px solid var(--pna-line);
        cursor: pointer;
        transition: transform var(--pna-dur-release) var(--pna-ease-out);
        -webkit-tap-highlight-color: transparent;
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

      label:active {
        transform: translateY(1px);
        transition-duration: var(--pna-dur-press);
      }

      /* The bold word is measured in advance, so choosing never reflows the row. */
      .text {
        position: relative;
        display: inline-grid;
        padding-block: 4px;
        overflow-wrap: anywhere;
      }

      .text::after {
        /* Empty alternative text: the copy only reserves width, a screen reader never hears it. */
        content: attr(data-text) / "";
        height: 0;
        overflow: hidden;
        visibility: hidden;
        font-weight: 650;
      }

      .rule {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        height: 2px;
        background: var(--pna-text);
        transform: scaleX(0);
        transform-origin: left;
        transition: transform var(--pna-dur-2) var(--pna-ease-out);
      }

      .chosen {
        color: var(--pna-text);
        font-weight: 650;
      }

      .chosen .rule {
        transform: scaleX(1);
      }

      input:focus-visible ~ .text {
        outline: 2px solid var(--pna-text);
        outline-offset: 4px;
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
        (option) => html`<label class=${option.value === this.value ? "chosen" : ""}>
          <input
            type="radio"
            name=${this.name}
            .value=${option.value}
            .checked=${option.value === this.value}
            @change=${() => this.choose(option.value)}
          />
          <span class="text" data-text=${option.label}>${option.label}<span class="rule" aria-hidden="true"></span></span>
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
