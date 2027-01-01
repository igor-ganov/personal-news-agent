import { css, html, LitElement } from "lit";
import { baseCss } from "../styles/tokens.js";

/**
 * A block of the page with a title row and a body. The whole content area is one
 * slot. Like a paper, it is set off by a hairline above, never boxed: no
 * frame, no radius, no shadow; `flat` drops the rule and the padding.
 */
export class UiCard extends LitElement {
  static override properties = {
    heading: { type: String },
    subtitle: { type: String },
    flat: { type: Boolean },
  };

  declare heading: string;
  declare subtitle: string;
  declare flat: boolean;

  constructor() {
    super();
    this.heading = "";
    this.subtitle = "";
    this.flat = false;
  }

  static override styles = [
    baseCss,
    css`
      :host {
        display: block;
      }

      .card {
        padding: var(--pna-gap) 0;
        border-top: 1px solid var(--pna-line);
      }

      .card.flat {
        padding: 0;
        border-top: none;
      }

      header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: var(--pna-gap-sm);
        margin-bottom: var(--pna-gap-sm);
      }

      h2 {
        margin: 0;
        font-size: 1.2rem;
        line-height: 1.2;
      }

      .subtitle {
        margin: 2px 0 0;
        font-size: 0.8125rem;
        color: var(--pna-text-dim);
      }
    `,
  ];

  override render() {
    const hasHeader = this.heading.length > 0 || this.subtitle.length > 0;
    return html`
      <section class="card ${this.flat ? "flat" : ""}" part="card">
        ${hasHeader
          ? html`
              <header>
                <div class="grow">
                  ${this.heading ? html`<h2>${this.heading}</h2>` : null}
                  ${this.subtitle ? html`<p class="subtitle">${this.subtitle}</p>` : null}
                </div>
                <slot name="actions"></slot>
              </header>
            `
          : null}
        <slot></slot>
      </section>
    `;
  }
}

customElements.define("ui-card", UiCard);

declare global {
  interface HTMLElementTagNameMap {
    "ui-card": UiCard;
  }
}
