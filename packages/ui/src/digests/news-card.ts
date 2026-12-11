import { readingMinutes, type DigestItem } from "@pna/core";
import { css, html, nothing, type TemplateResult } from "lit";
import { formatDate } from "../format/labels.js";
import "../components/ui-poster.js";

/** Where an item came from, when, and how long its article takes, in one line; `topic` leads when given. */
export const kicker = (item: DigestItem, topic = ""): string => {
  const minutes = readingMinutes(item);
  return [topic, item.sourceTitle, formatDate(item.publishedAt), minutes > 0 ? `${minutes} мин` : ""]
    .filter((part) => part.length > 0)
    .join(" · ");
};

/**
 * One news card linking to its article. The lead card carries a wide poster;
 * the rest are compact rows with a thumbnail, so the eye has somewhere to start.
 * A card holds only the gist; the whole story opens on tap.
 */
export const newsCard = (item: DigestItem, href: string, lead: boolean, topic = ""): TemplateResult =>
  html`<a class=${lead ? "card lead" : "card"} href=${href}>
    <span class="text">
      <span class="kicker">${kicker(item, topic)}</span>
      <span class="title">${item.title}</span>
      ${item.summary ? html`<span class="gist">${item.summary}</span>` : nothing}
    </span>
    <ui-poster src=${item.imageUrl ?? ""} label=${item.sourceTitle}></ui-poster>
  </a>`;

export const newsCardCss = css`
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
`;
