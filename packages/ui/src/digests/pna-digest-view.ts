import type { Digest, DigestItem } from "@pna/core";
import { css, html, LitElement, nothing } from "lit";
import { formatDateTime } from "../format/labels.js";
import { routeHref } from "../routing/route.js";
import { baseCss } from "../styles/tokens.js";
import { newsCard, newsCardCss } from "./news-card.js";

export { kicker } from "./news-card.js";

interface Placed {
  readonly item: DigestItem;
  /** The item's place in the whole digest, which is what its article route names. */
  readonly index: number;
}

/** Numbers every item through the digest, so a section knows where its items stand. */
const placed = (digest: Digest): readonly (readonly Placed[])[] => {
  const starts = digest.sections.map((_, i) =>
    digest.sections.slice(0, i).reduce((sum, section) => sum + section.items.length, 0),
  );
  return digest.sections.map((section, i) =>
    section.items.map((item, j) => ({ item, index: (starts[i] ?? 0) + j })),
  );
};

/**
 * One digest as a news feed: the day's gist, then a card per item. The first
 * card leads with a wide poster; the rest are compact rows with a thumbnail,
 * so the eye has somewhere to start and the feed does not read as a column of
 * equal boxes. A card holds only the gist; the whole story opens on tap.
 */
export class PnaDigestView extends LitElement {
  static override properties = {
    digest: { type: Object },
  };

  declare digest: Digest;

  static override styles = [
    baseCss,
    newsCardCss,
    css`
      :host {
        display: block;
      }

      h3 {
        margin: 0 0 4px;
        font-size: 1.15rem;
        line-height: 1.3;
      }

      .when {
        margin: 0 0 var(--pna-gap-sm);
        font-size: 0.8rem;
        color: var(--pna-text-dim);
      }

      .summary {
        margin: 0 0 var(--pna-gap);
        line-height: 1.5;
      }

      h4 {
        margin: var(--pna-gap-lg) 0 0;
        font-size: 0.95rem;
        font-style: italic;
        font-weight: 600;
        color: var(--pna-text-dim);
      }

    `,
  ];

  private renderCard({ item, index }: Placed) {
    return newsCard(item, routeHref({ name: "article", digestId: this.digest.id, index }), index === 0);
  }

  override render() {
    const digest = this.digest;
    if (!digest) return nothing;
    const sections = placed(digest);

    return html`
      <h3>${digest.headline}</h3>
      <p class="when">Собрано ${formatDateTime(digest.generatedAt)}</p>
      <p class="summary">${digest.summary}</p>
      <div class="feed">
        ${digest.sections.map(
          (section, i) => html`<section>
            <h4>${section.title}</h4>
            ${(sections[i] ?? []).map((entry) => this.renderCard(entry))}
          </section>`,
        )}
      </div>
    `;
  }
}

customElements.define("pna-digest-view", PnaDigestView);

declare global {
  interface HTMLElementTagNameMap {
    "pna-digest-view": PnaDigestView;
  }
}
