import { css, html, LitElement } from "lit";
import { emit } from "../events.js";
import { drawnIcon, iconCss } from "../sketch/icons.js";
import { baseCss } from "../styles/tokens.js";

/**
 * A checkbox: a square box ruled in the control border and an ink tick. The native input stays in
 * place, transparent over the whole row, so focus, keyboard and screen readers
 * get the real control while the eye gets the drawing.
 */
export class UiCheck extends LitElement {
  static override properties = {
    label: { type: String },
    checked: { type: Boolean, reflect: true },
  };

  declare label: string;
  declare checked: boolean;

  constructor() {
    super();
    this.label = "";
    this.checked = false;
  }

  static override styles = [
    baseCss,
    iconCss,
    css`
      :host {
        display: block;
      }

      label {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--pna-gap);
        min-height: 48px;
        cursor: pointer;
        transition: transform var(--pna-dur-release) var(--pna-ease-out);
        -webkit-tap-highlight-color: transparent;
      }

      label:active {
        transform: translateY(1px);
        transition-duration: var(--pna-dur-press);
      }

      .text {
        overflow-wrap: anywhere;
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

      .box {
        display: grid;
        place-items: center;
        flex: none;
        width: 24px;
        height: 24px;
        border: 1.5px solid var(--pna-border);
        border-radius: 0;
        color: var(--pna-text);
      }

      input:checked + .text + .box {
        border-color: var(--pna-text);
      }

      .box .icon {
        width: 20px;
        height: 20px;
      }

      input:focus-visible + .text + .box {
        outline: 2px solid var(--pna-text);
        outline-offset: 3px;
      }
    `,
  ];

  private change(event: Event): void {
    this.checked = (event.target as HTMLInputElement).checked;
    emit<boolean>(this, "check-change", this.checked);
  }

  override render() {
    return html`<label>
      <input type="checkbox" .checked=${this.checked} @change=${(e: Event) => this.change(e)} />
      <span class="text">${this.label}</span>
      <span class="box" aria-hidden="true">
        ${this.checked ? drawnIcon("tick") : null}
      </span>
    </label>`;
  }
}

customElements.define("ui-check", UiCheck);

declare global {
  interface HTMLElementTagNameMap {
    "ui-check": UiCheck;
  }
}
