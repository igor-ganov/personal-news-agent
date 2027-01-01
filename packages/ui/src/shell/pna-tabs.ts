import { css, html, LitElement, nothing } from "lit";
import { emit } from "../events.js";
import { baseCss } from "../styles/tokens.js";

export interface TabDef {
  readonly id: string;
  readonly label: string;
  readonly badge?: string;
}

/** Where the indicator sits: the current tab's left edge and width inside the strip. */
interface Placement {
  readonly left: number;
  readonly width: number;
}

const placementOf = (tab: HTMLElement | undefined): Placement | undefined =>
  tab ? { left: tab.offsetLeft, width: tab.offsetWidth } : undefined;

/** One 1px-wide bar stretched to the tab by transform only, so the slide stays on the compositor. */
const transformOf = ({ left, width }: Placement): string => `translateX(${left}px) scaleX(${width})`;

/**
 * The tab strip inside a topic: news, skills, sources, settings. A paper's
 * section bar: dim words over a hairline, the current one in ink over a single
 * 2px ink indicator that slides to whichever tab becomes current.
 */
export class PnaTabs extends LitElement {
  static override properties = {
    tabs: { type: Array },
    active: { type: String },
  };

  declare tabs: readonly TabDef[];
  declare active: string;

  /** Re-places the indicator when the strip reflows: a new text size, a turned phone. */
  private readonly resize = new ResizeObserver(() => this.place());

  constructor() {
    super();
    this.tabs = [];
    this.active = "";
  }

  static override styles = [
    baseCss,
    css`
      :host {
        display: block;
      }

      nav {
        position: relative;
        display: flex;
        overflow-x: auto;
        scrollbar-width: none;
        box-shadow: inset 0 -1px 0 var(--pna-line);
      }

      nav::-webkit-scrollbar {
        display: none;
      }

      button {
        flex: 1 0 auto;
        min-height: 48px;
        padding: 0 14px;
        border: none;
        background: none;
        color: var(--pna-text-dim);
        font: inherit;
        font-size: 0.9375rem;
        cursor: pointer;
        white-space: nowrap;
        transition:
          transform var(--pna-dur-release) var(--pna-ease-out),
          color var(--pna-dur-1) var(--pna-ease-out);
        -webkit-tap-highlight-color: transparent;
      }

      button:active {
        transform: translateY(1px);
        transition-duration: var(--pna-dur-press);
      }

      button:focus-visible {
        outline: 2px solid var(--pna-text);
        outline-offset: -4px;
      }

      button[aria-selected="true"] {
        color: var(--pna-text);
        font-weight: 650;
      }

      /* The bold word is measured in advance, so choosing a tab never moves the others. */
      .word {
        display: inline-grid;
      }

      .word::after {
        /* Empty alternative text: the copy only reserves width, a screen reader never hears it. */
        content: attr(data-text) / "";
        height: 0;
        overflow: hidden;
        visibility: hidden;
        font-weight: 650;
      }

      .indicator {
        position: absolute;
        left: 0;
        bottom: 0;
        width: 1px;
        height: 2px;
        background: var(--pna-rule);
        transform-origin: left;
        pointer-events: none;
      }

      .indicator:not([data-tab]) {
        visibility: hidden;
      }

      /* Only a placed indicator slides; the first placement is instant. */
      .indicator[data-ready] {
        transition: transform var(--pna-dur-2) var(--pna-ease-out);
      }

      .badge {
        margin-left: 5px;
        font-size: 0.75rem;
        font-weight: 400;
        color: var(--pna-text-dim);
      }
    `,
  ];

  override connectedCallback(): void {
    super.connectedCallback();
    this.updateComplete.then(() => {
      const nav = this.renderRoot.querySelector("nav");
      if (nav) this.resize.observe(nav);
    });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.resize.disconnect();
  }

  override updated(): void {
    this.place();
  }

  /** Moves the indicator under the current tab, then lets later moves slide. */
  private place(): void {
    const indicator = this.renderRoot.querySelector<HTMLElement>(".indicator");
    const placement = placementOf(this.renderRoot.querySelector<HTMLElement>("[aria-selected='true']") ?? undefined);
    if (!indicator || !placement) return;
    indicator.style.transform = transformOf(placement);
    requestAnimationFrame(() => indicator.toggleAttribute("data-ready", true));
  }

  override render() {
    const current = this.tabs.some((tab) => tab.id === this.active) ? this.active : undefined;
    return html`
      <nav role="tablist">
        ${this.tabs.map(
          (tab) => html`
            <button
              role="tab"
              aria-selected=${current === tab.id ? "true" : "false"}
              @click=${() => emit<string>(this, "tab-select", tab.id)}
            >
              <span class="word" data-text=${tab.label}>${tab.label}</span>${tab.badge
                ? html`<span class="badge">${tab.badge}</span>`
                : nothing}
            </button>
          `,
        )}
        <span class="indicator" aria-hidden="true" data-tab=${current ?? nothing}></span>
      </nav>
    `;
  }
}

customElements.define("pna-tabs", PnaTabs);

declare global {
  interface HTMLElementTagNameMap {
    "pna-tabs": PnaTabs;
  }
}
