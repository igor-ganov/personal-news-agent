import { css, html, LitElement, nothing } from "lit";
import { baseCss } from "../styles/tokens.js";

/**
 * The app's only button. How it is printed says how much it matters: the main
 * action of a screen is a solid ink block, a secondary one an underlined word,
 * a quiet one plain text. Every size is a full 44px tap target, a press answers
 * at once (MO-3), and `busy` shows progress without changing the layout.
 */
type Variant = "primary" | "secondary" | "ghost" | "danger";

/** Which variants carry an underline under their word. */
const UNDERLINED: ReadonlySet<Variant> = new Set(["secondary", "danger"]);

export class UiButton extends LitElement {
  static override properties = {
    variant: { type: String },
    size: { type: String },
    disabled: { type: Boolean, reflect: true },
    busy: { type: Boolean },
    unavailable: { type: Boolean, reflect: true },
  };

  declare variant: Variant;
  declare size: "md" | "sm";
  declare disabled: boolean;
  declare busy: boolean;
  /**
   * Cannot be pressed right now, yet stays focusable: pressing it is what made
   * it unavailable, and a `disabled` button would drop the focus on the floor.
   */
  declare unavailable: boolean;

  constructor() {
    super();
    this.unavailable = false;
    // Capture on the host runs before any listener the page put on it, so the press never reaches them.
    this.addEventListener(
      "click",
      (event) => {
        if (this.unavailable) event.stopImmediatePropagation();
      },
      { capture: true },
    );
    this.variant = "secondary";
    this.size = "md";
    this.disabled = false;
    this.busy = false;
  }

  static override styles = [
    baseCss,
    css`
      :host {
        display: inline-flex;
      }

      button {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: var(--pna-gap-sm);
        min-height: var(--pna-tap);
        padding: 0 16px;
        border: none;
        border-radius: 0;
        background: none;
        color: var(--pna-text);
        font: inherit;
        font-weight: 500;
        cursor: pointer;
        width: 100%;
        transition: transform var(--pna-dur-release) var(--pna-ease-out), opacity var(--pna-dur-release) var(--pna-ease-out);
        -webkit-tap-highlight-color: transparent;
      }

      button:active:not(:disabled):not([aria-disabled="true"]) {
        transform: scale(0.97);
        transition-duration: var(--pna-dur-press);
      }

      .caption.underlined {
        text-decoration: underline;
        text-decoration-thickness: 1.5px;
        text-underline-offset: 5px;
      }

      button:focus-visible {
        outline: 2px solid var(--pna-text);
        outline-offset: 3px;
      }

      button:disabled,
      button[aria-disabled="true"] {
        opacity: 0.5;
        cursor: default;
      }

      :host([size="sm"]) button,
      button.sm {
        padding: 0 10px;
        font-size: 0.9375rem;
      }

      button.secondary,
      button.ghost,
      button.danger {
        padding-inline: 4px;
      }

      button.primary {
        min-height: 48px;
        padding-inline: 20px;
        background: var(--pna-accent);
        color: var(--pna-accent-text);
        font-weight: 600;
      }

      button.primary:focus-visible {
        outline-color: var(--pna-accent);
      }

      button.ghost {
        font-weight: 400;
        color: var(--pna-text-dim);
      }

      button.danger {
        color: var(--pna-danger);
      }

      .spinner {
        width: 14px;
        height: 14px;
        border: 2px solid currentColor;
        border-right-color: transparent;
        border-radius: 50%;
        animation: spin 0.7s linear infinite;
      }

      @keyframes spin {
        to {
          transform: rotate(360deg);
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .spinner {
          animation-duration: 2s;
        }
      }
    `,
  ];

  override render() {
    return html`
      <button
        class="${this.variant} ${this.size}"
        ?disabled=${this.disabled || this.busy}
        aria-disabled=${this.unavailable ? "true" : nothing}
        part="button"
      >
        ${this.busy ? html`<span class="spinner" aria-hidden="true"></span>` : null}
        <span class="caption ${UNDERLINED.has(this.variant) ? "underlined" : ""}"><slot></slot></span>
      </button>
    `;
  }
}

customElements.define("ui-button", UiButton);

declare global {
  interface HTMLElementTagNameMap {
    "ui-button": UiButton;
  }
}
