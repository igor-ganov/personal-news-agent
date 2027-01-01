import type { FeedTerm } from "@pna/core";
import { css, html, LitElement, nothing, type PropertyValues } from "lit";
import { emit } from "../events.js";
import { baseCss } from "../styles/tokens.js";
import "../components/ui-button.js";

/**
 * NT-5, MO-6: the explainer of one term, a modal sheet that slides up from the
 * bottom. It opens while `term` is set and closes, sliding down, when it is
 * cleared. Escape, a tap outside it and «Понятно» announce `term-close`; the
 * screen takes the term out of the address, which clears `term`, so Back on a
 * phone closes the sheet the same way.
 */
export class PnaTermSheet extends LitElement {
  static override properties = {
    term: { type: Object },
  };

  /** The term on show; undefined keeps the sheet closed. */
  declare term: FeedTerm | undefined;
  /** What the sheet shows while it slides away after `term` was cleared. */
  private shown: FeedTerm | undefined;

  constructor() {
    super();
    this.term = undefined;
  }

  static override styles = [
    baseCss,
    css`
      dialog {
        box-sizing: border-box;
        width: 100%;
        max-width: 36rem;
        max-height: 80vh;
        margin: auto auto 0;
        padding: 0;
        border: none;
        border-top: 2px solid var(--pna-rule);
        background: var(--pna-bg);
        color: var(--pna-text);
        overflow: auto;
      }

      dialog[open] {
        animation: rise var(--pna-dur-3) var(--pna-ease-out) both;
      }

      dialog[data-closing] {
        animation: sink var(--pna-dur-1) var(--pna-ease-in) both;
      }

      dialog::backdrop {
        background: var(--pna-scrim);
        animation: fade var(--pna-dur-3) var(--pna-ease-out) both;
      }

      dialog[data-closing]::backdrop {
        animation: fade var(--pna-dur-1) var(--pna-ease-in) reverse both;
      }

      @keyframes rise {
        from {
          transform: translateY(100%);
        }
      }

      @keyframes sink {
        to {
          transform: translateY(100%);
        }
      }

      @keyframes fade {
        from {
          opacity: 0;
        }
      }

      .panel {
        padding: var(--pna-gap-lg) var(--pna-page) calc(var(--pna-gap) + env(safe-area-inset-bottom));
      }

      h2 {
        margin: 0;
        font-family: var(--pna-hand);
        font-stretch: normal;
        font-size: 1.5rem;
        font-weight: 600;
        line-height: 1.2;
        color: var(--pna-note);
      }

      p {
        margin: var(--pna-gap-sm) 0 var(--pna-gap);
        font-size: 1.0625rem;
        line-height: 1.55;
      }
    `,
  ];

  override updated(changed: PropertyValues<this>): void {
    if (!changed.has("term")) return;
    const dialog = this.renderRoot.querySelector("dialog");
    if (!dialog) return;
    if (this.term) this.open(dialog);
    else void this.shut(dialog);
  }

  private open(dialog: HTMLDialogElement): void {
    this.shown = this.term;
    dialog.removeAttribute("data-closing");
    if (!dialog.open) dialog.showModal?.();
    // The first control is in another shadow root: focus it by hand, as not every WebView delegates there.
    this.renderRoot.querySelector("ui-button")?.shadowRoot?.querySelector("button")?.focus();
  }

  /** Slides the sheet away, then closes it; at once when nothing animates (less motion). */
  private async shut(dialog: HTMLDialogElement): Promise<void> {
    if (!dialog.open) return;
    dialog.setAttribute("data-closing", "");
    const running = dialog.getAnimations?.() ?? [];
    await Promise.allSettled(running.map((animation) => animation.finished));
    // A term opened again meanwhile keeps the sheet up.
    if (this.term) return;
    dialog.removeAttribute("data-closing");
    dialog.close();
    this.shown = undefined;
  }

  private dismiss(): void {
    emit(this, "term-close", undefined);
  }

  override render() {
    const term = this.term ?? this.shown;
    return html`<dialog
      aria-labelledby="term"
      aria-describedby="explanation"
      @cancel=${(e: Event) => {
        // The screen closes it through the address, with the slide.
        e.preventDefault();
        this.dismiss();
      }}
      @click=${(e: Event) => {
        if (e.target === e.currentTarget) this.dismiss();
      }}
    >
      <div class="panel">
        ${term
          ? html`<h2 id="term">${term.term}</h2>
              <p id="explanation">${term.explanation}</p>`
          : nothing}
        <ui-button variant="secondary" @click=${() => this.dismiss()}>Понятно</ui-button>
      </div>
    </dialog>`;
  }
}

customElements.define("pna-term-sheet", PnaTermSheet);

declare global {
  interface HTMLElementTagNameMap {
    "pna-term-sheet": PnaTermSheet;
  }
}
