import { css, html, LitElement, nothing, type PropertyValues } from "lit";
import { sketchLine } from "../sketch/path.js";
import { seedOf } from "../sketch/seed.js";
import { baseCss } from "../styles/tokens.js";

/** Pencil hatching across the placeholder, drawn in the label's own hand. */
const hatching = (label: string): string => {
  const seed = seedOf(label);
  return Array.from({ length: 7 }, (_, i) =>
    sketchLine({ seed: seed + i, wobble: 1.4 })(-20 + i * 34, 92, 40 + i * 34, -2),
  ).join(" ");
};

/**
 * The picture of a news item, or a drawn stand-in when there is none.
 *
 * The picture is decorative — the title beside it says what it shows — so it
 * carries an empty alt. It loads lazily and without a referrer, which many
 * image hosts need before they serve a picture to another site. A picture
 * that fails to load turns into the stand-in rather than a broken frame.
 * The host sets the shape with `aspect-ratio`.
 */
export class UiPoster extends LitElement {
  static override properties = {
    src: { type: String },
    label: { type: String },
    _failed: { state: true },
  };

  declare src: string;
  /** Written on the stand-in: usually the source name. */
  declare label: string;
  private declare _failed: boolean;

  constructor() {
    super();
    this.src = "";
    this.label = "";
    this._failed = false;
  }

  static override styles = [
    baseCss,
    css`
      :host {
        display: block;
        position: relative;
        overflow: hidden;
        aspect-ratio: 16 / 9;
        border-radius: var(--pna-radius);
        background: color-mix(in srgb, var(--pna-text) 6%, var(--pna-bg));
      }

      img {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: cover;
      }

      .placeholder {
        position: absolute;
        inset: 0;
        display: grid;
        place-items: center;
        padding: var(--pna-gap-sm);
        color: var(--pna-text-dim);
      }

      svg {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        color: var(--pna-line);
      }

      svg path {
        fill: none;
        stroke: currentColor;
        stroke-width: 1.2;
        stroke-linecap: round;
        vector-effect: non-scaling-stroke;
      }

      .name {
        position: relative;
        max-width: 100%;
        overflow: hidden;
        font-family: var(--pna-hand);
        font-size: 1.15rem;
        text-overflow: ellipsis;
        white-space: nowrap;
        background: color-mix(in srgb, var(--pna-text) 6%, var(--pna-bg));
        padding: 0 6px;
      }
    `,
  ];

  override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("src")) this._failed = false;
  }

  override render() {
    return this.src && !this._failed
      ? html`<img
          src=${this.src}
          alt=""
          loading="lazy"
          decoding="async"
          referrerpolicy="no-referrer"
          @error=${() => (this._failed = true)}
        />`
      : html`<div class="placeholder" aria-hidden="true">
          <svg viewBox="0 0 200 90" preserveAspectRatio="none"><path d=${hatching(this.label)}></path></svg>
          ${this.label ? html`<span class="name">${this.label}</span>` : nothing}
        </div>`;
  }
}

customElements.define("ui-poster", UiPoster);

declare global {
  interface HTMLElementTagNameMap {
    "ui-poster": UiPoster;
  }
}
