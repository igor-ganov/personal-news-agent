import { css, html, LitElement, nothing } from "lit";
import { drawnIcon, iconCss } from "../sketch/icons.js";
import { baseCss } from "../styles/tokens.js";

export type ChipTone = "neutral" | "accent" | "ok" | "warn" | "danger";

/**
 * A small status word. With `selectable` it becomes a toggle: the chosen word
 * of several is set in bold over an ink rule, as a paper marks its current
 * section; with `multiple` as well, each chosen word gets a tick instead, so
 * "any of these" never looks like "one of these". With `navigation` it is a
 * place to go, not a toggle: `current` marks where the reader is
 * (`aria-current`) and the rule is left to the row that owns the chips.
 */
export class UiChip extends LitElement {
  static override properties = {
    tone: { type: String },
    selectable: { type: Boolean },
    selected: { type: Boolean, reflect: true },
    multiple: { type: Boolean },
    navigation: { type: Boolean },
    current: { type: Boolean, reflect: true },
  };

  declare tone: ChipTone;
  declare selectable: boolean;
  declare selected: boolean;
  declare multiple: boolean;
  declare navigation: boolean;
  declare current: boolean;

  constructor() {
    super();
    this.tone = "neutral";
    this.selectable = false;
    this.selected = false;
    this.multiple = false;
    this.navigation = false;
    this.current = false;
  }

  /** Puts the focus on the chip's own button. */
  override focus(options?: FocusOptions): void {
    this.renderRoot.querySelector("button")?.focus(options);
  }

  static override styles = [
    baseCss,
    iconCss,
    css`
      /* A chip keeps its width in a scrolling row, and wraps only when it is wider than its container. */
      :host {
        display: inline-flex;
        flex-shrink: 0;
        max-width: 100%;
      }

      .chip {
        position: relative;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 2px 4px;
        border: none;
        background: none;
        color: var(--pna-text-dim);
        font-size: 0.8rem;
        line-height: 1.5;
        text-align: start;
      }

      button.chip {
        min-height: var(--pna-tap);
        padding: 0 14px;
        font: inherit;
        font-size: 0.9375rem;
        cursor: pointer;
        transition: transform var(--pna-dur-release) var(--pna-ease-out);
        -webkit-tap-highlight-color: transparent;
      }

      button.chip:active {
        transform: scale(0.97);
        transition-duration: var(--pna-dur-press);
      }

      /* The bold word is measured in advance, so choosing a chip never shifts its neighbours. */
      .word {
        display: inline-grid;
      }

      .word::after {
        content: attr(data-text);
        height: 0;
        overflow: hidden;
        visibility: hidden;
        font-weight: 650;
      }

      .rule {
        position: absolute;
        left: 14px;
        right: 14px;
        bottom: 6px;
        height: 2px;
        background: var(--pna-text);
        transform: scaleX(0);
        transition: transform var(--pna-dur-2) var(--pna-ease-out);
      }

      :host([selected]) .rule {
        transform: scaleX(1);
      }

      button.chip:focus-visible {
        outline: 2px solid var(--pna-text);
        outline-offset: 2px;
        border-radius: var(--pna-radius-sm);
      }

      .accent {
        color: var(--pna-accent);
      }
      .ok {
        color: var(--pna-ok);
      }
      .warn {
        color: var(--pna-warn);
      }
      .danger {
        color: var(--pna-danger);
      }

      :host([selected]) .chip,
      :host([current]) .chip {
        color: var(--pna-text);
        font-weight: 650;
      }

      .tick {
        display: inline-grid;
        width: 18px;
        height: 18px;
      }

      .tick .icon {
        width: 18px;
        height: 18px;
      }

      button.multi {
        padding-inline: 6px 12px;
      }
    `,
  ];

  /** The label as plain text, for reserving the width of its bold form. */
  private label(): string {
    return this.textContent?.trim() ?? "";
  }

  override render() {
    if (this.navigation)
      return html`<button class="chip" part="chip" aria-current=${this.current ? "true" : nothing}>
        <span class="word" data-text=${this.label()}><slot></slot></span>
      </button>`;
    return this.selectable
      ? html`<button
          class="chip ${this.tone} ${this.multiple ? "multi" : ""}"
          part="chip"
          aria-pressed=${this.selected ? "true" : "false"}
        >
          ${this.multiple
            ? html`<span class="tick" aria-hidden="true">${this.selected ? drawnIcon("tick") : null}</span>`
            : null}
          <span class="word" data-text=${this.label()}><slot></slot></span>
          ${this.multiple ? null : html`<span class="rule" aria-hidden="true"></span>`}
        </button>`
      : html`<span class="chip ${this.tone}" part="chip"><slot></slot></span>`;
  }
}

customElements.define("ui-chip", UiChip);

declare global {
  interface HTMLElementTagNameMap {
    "ui-chip": UiChip;
  }
}
