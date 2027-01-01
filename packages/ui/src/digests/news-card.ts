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

/** What a card shows, whatever it was made from. */
export interface CardView {
  readonly title: string;
  readonly gist: string;
  readonly kicker: string;
  readonly imageUrl: string;
  readonly sourceTitle: string;
  /** A line above the kicker saying what kind of item this is, e.g. «Учёба · Психология». */
  readonly kind?: string;
}

let cards = 0;

/**
 * A wide empty frame on top of the lead card says nothing, so the lead shows a
 * poster only when there is a picture; a thumbnail keeps its fixed box either
 * way (no layout shift), hatched without a name too long for 88 px.
 */
const poster = (view: CardView, lead: boolean): TemplateResult | typeof nothing =>
  lead && !view.imageUrl
    ? nothing
    : html`<ui-poster src=${view.imageUrl} label=${lead ? view.sourceTitle : ""}></ui-poster>`;

/**
 * One card linking to its article. The lead card carries a wide poster; the
 * rest are compact rows with a thumbnail, so the eye has somewhere to start.
 * A card holds only the gist; the whole story opens on tap. The link is named
 * by its title alone and described by the rest, so a screen reader does not
 * read the whole gist as the name.
 */
export const card = (view: CardView, href: string, lead: boolean): TemplateResult => {
  const id = `card-${(cards += 1)}`;
  return html`<a
    class=${lead ? "card lead" : "card"}
    href=${href}
    aria-labelledby=${`${id}-title`}
    aria-describedby=${[view.kind ? `${id}-kind` : "", `${id}-kicker`, view.gist ? `${id}-gist` : ""].filter(Boolean).join(" ")}
  >
    <span class="text">
      ${view.kind ? html`<span class="kind" id=${`${id}-kind`}>${view.kind}</span>` : nothing}
      <span class="kicker" id=${`${id}-kicker`}>${view.kicker}</span>
      <span class="title" id=${`${id}-title`}>${view.title}</span>
      ${view.gist ? html`<span class="gist" id=${`${id}-gist`}>${view.gist}</span>` : nothing}
    </span>
    ${poster(view, lead)}
  </a>`;
};

/** A digest's news item as a card; `topic` leads the kicker when given. */
export const newsCard = (item: DigestItem, href: string, lead: boolean, topic = ""): TemplateResult =>
  card(
    {
      title: item.title,
      gist: item.summary,
      kicker: kicker(item, topic),
      imageUrl: item.imageUrl ?? "",
      sourceTitle: item.sourceTitle,
    },
    href,
    lead,
  );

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

  .kind {
    display: block;
    font-family: var(--pna-hand);
    font-size: 1.15rem;
    line-height: 1.2;
    color: var(--pna-text);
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
