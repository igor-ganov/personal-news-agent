import { css, html, LitElement } from "lit";
import { emit } from "../events.js";
import { baseCss } from "../styles/tokens.js";

/** The sticky top bar: optional back button, title, and a slot for actions. */
export class PnaAppBar extends LitElement {
  static override properties = {
    heading: { type: String },
    subtitle: { type: String },
    canGoBack: { type: Boolean },
    headingLevel: { type: Number },
  };

  declare heading: string;
  declare subtitle: string;
  declare canGoBack: boolean;
  /** 1 by default; 0 makes the title plain text, for a reading screen whose article carries the page's h1. */
  declare headingLevel: 0 | 1;

  constructor() {
    super();
    this.heading = "";
    this.subtitle = "";
    this.canGoBack = false;
    this.headingLevel = 1;
  }

  /** Moves focus to the screen's title, so a screen reader starts reading the new screen there. */
  async focusHeading(): Promise<void> {
    await this.updateComplete;
    this.renderRoot.querySelector<HTMLElement>(".title")?.focus({ preventScroll: true });
  }

  static override styles = [
    baseCss,
    css`
      :host {
        display: block;
        position: sticky;
        top: 0;
        z-index: 10;
        background: var(--pna-bg);
        padding-top: env(safe-area-inset-top);
        border-bottom: 1px solid var(--pna-line);
      }

      /* The actions move to a line of their own when large text leaves the title no room. */
      .bar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--pna-gap-sm);
        min-height: 56px;
        padding: 4px var(--pna-gap-sm) 4px var(--pna-page);
      }

      .bar > .grow {
        flex: 1 1 6rem;
        min-width: 6rem;
      }

      slot[name="actions"] {
        display: flex;
        margin-left: auto;
      }

      .back {
        display: grid;
        place-items: center;
        width: var(--pna-tap);
        height: var(--pna-tap);
        margin-left: -10px;
        border: none;
        background: none;
        color: var(--pna-text);
        cursor: pointer;
      }

      .back svg {
        width: 24px;
        height: 24px;
      }

      .back path {
        fill: none;
        stroke: currentColor;
        stroke-width: 1.8;
        stroke-linecap: round;
        stroke-linejoin: round;
      }

      @media (prefers-color-scheme: dark) {
        .back {
          color: var(--pna-accent);
        }
      }

      .title {
        outline: none;
        margin: 0;
        font-family: var(--pna-head);
        font-stretch: var(--pna-head-stretch);
        font-size: 1.25rem;
        font-weight: 800;
        line-height: 1.2;
        /* Large text wraps the title rather than cutting it off. */
        overflow-wrap: anywhere;
      }

      .subtitle {
        font-size: 0.78rem;
        color: var(--pna-text-dim);
      }
    `,
  ];

  override render() {
    return html`
      <div class="bar">
        ${this.canGoBack
          ? html`<button class="back" aria-label="Назад" @click=${() => emit(this, "go-back", null)}>
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <path d="M15.5 5.2 C 12.6 8.1 10.4 10.3 7.6 12.2 C 10.5 14 12.8 16.1 15.2 19"></path>
              </svg>
            </button>`
          : null}
        <div class="grow">
          ${this.headingLevel === 0
            ? html`<div class="title" tabindex="-1">${this.heading}</div>`
            : html`<h1 class="title" tabindex="-1">${this.heading}</h1>`}
          ${this.subtitle ? html`<div class="subtitle truncate">${this.subtitle}</div>` : null}
        </div>
        <slot name="actions"></slot>
      </div>
      <slot name="tabs"></slot>
    `;
  }
}

customElements.define("pna-app-bar", PnaAppBar);

declare global {
  interface HTMLElementTagNameMap {
    "pna-app-bar": PnaAppBar;
  }
}
