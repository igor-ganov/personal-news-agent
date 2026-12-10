import { readingMinutes, type Digest, type DigestItem } from "@pna/core";
import { css, html, LitElement, nothing } from "lit";
import { formatDate, formatDateTime } from "../format/labels.js";
import { routeHref } from "../routing/route.js";
import { baseCss } from "../styles/tokens.js";
import "../components/ui-poster.js";

/** Where an item came from, when, and how long its article takes, in one line. */
export const kicker = (item: DigestItem): string => {
  const minutes = readingMinutes(item);
  return [item.sourceTitle, formatDate(item.publishedAt), minutes > 0 ? `${minutes} мин` : ""]
    .filter((part) => part.length > 0)
    .join(" · ");
};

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

      a.card {
        display: grid;
        grid-template-columns: 1fr 88px;
        gap: var(--pna-gap);
        align-items: start;
        padding: var(--pna-gap) 0;
        border-bottom: 1px solid var(--pna-line);
        color: inherit;
        text-decoration: none;
      }

      a.card:focus-visible {
        outline: 2px solid var(--pna-text);
        outline-offset: 2px;
      }

      a.card ui-poster {
        aspect-ratio: 1;
      }

      a.card.lead {
        grid-template-columns: 1fr;
        gap: var(--pna-gap-sm);
      }

      a.card.lead ui-poster {
        order: -1;
        aspect-ratio: 16 / 9;
      }

      .kicker {
        display: block;
        margin-bottom: 2px;
        font-size: 0.78rem;
        color: var(--pna-text-dim);
      }

      .title {
        display: block;
        font-weight: 600;
        line-height: 1.3;
      }

      .lead .title {
        font-size: 1.2rem;
      }

      .gist {
        display: -webkit-box;
        margin-top: 4px;
        overflow: hidden;
        font-size: 0.9rem;
        line-height: 1.45;
        color: var(--pna-text-dim);
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 3;
        line-clamp: 3;
      }
    `,
  ];

  private renderCard({ item, index }: Placed) {
    const href = routeHref({ name: "article", digestId: this.digest.id, index });
    return html`<a class=${index === 0 ? "card lead" : "card"} href=${href}>
      <span class="text">
        <span class="kicker">${kicker(item)}</span>
        <span class="title">${item.title}</span>
        ${item.summary ? html`<span class="gist">${item.summary}</span>` : nothing}
      </span>
      <ui-poster src=${item.imageUrl ?? ""} label=${item.sourceTitle}></ui-poster>
    </a>`;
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
