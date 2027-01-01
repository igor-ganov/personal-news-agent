import { loadFeedItem } from "@pna/app";
import type { FeedItem } from "@pna/core";
import { asDigestItem, feedKicker, feedKindLabel, routeHref, type NextInEdition } from "@pna/ui";
import { css, html, type PropertyValues } from "lit";
import { ConnectedElement } from "../context.js";
import { markItemRead } from "../reading.js";
import { close, goBack, navigate, replace } from "../router.js";
import { editionPlace, loadEditionPage, shownItem } from "./pna-home-screen.js";
import "@pna/ui";

/** One item of the feed, read in full (`#/f/<id>`); back returns to the feed as it was filtered. */
export class PnaFeedItemScreen extends ConnectedElement {
  static override properties = {
    itemId: { type: String },
    term: { type: Number },
    _item: { state: true },
    _error: { state: true },
  };

  declare itemId: string;
  /** NT-5: the term whose explainer is open, from the address; -1 when none. */
  declare term: number;
  private declare _item: FeedItem | undefined;
  private declare _error: string;

  constructor() {
    super();
    this.itemId = "";
    this.term = -1;
    this._item = undefined;
    this._error = "";
  }

  static override styles = css`
    :host {
      display: block;
    }

    main {
      padding: var(--pna-gap) var(--pna-gap) calc(var(--pna-gap-lg) * 2);
    }
  `;

  override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("term")) this.closedTerm = -1;
    if (!changed.has("itemId")) return;
    this._item = shownItem(this.itemId);
    this._error = "";
    // ED-9: opening an article is reading it.
    markItemRead(this.itemId);
    if (!this._item) void this.load();
    void this.knowEdition();
  }

  /** A reload lands here with no edition in memory: fetch it, then draw the next-in-edition link. */
  private async knowEdition(): Promise<void> {
    if (editionPlace(this.itemId)) return;
    if (await loadEditionPage(this.ctx)) this.requestUpdate();
  }

  /** A new article takes the focus to its title, as a new page would; a closed term keeps its own focus. */
  override updated(): void {
    if (!this._item || this._item.id === this.focusedId) return;
    this.focusedId = this._item.id;
    void this.renderRoot.querySelector("pna-article-view")?.focusTitle();
  }

  /** The article whose title last took the focus. */
  private focusedId = "";

  private async load(): Promise<void> {
    const id = this.itemId;
    const found = await loadFeedItem(this.ctx, id);
    if (id !== this.itemId) return;
    if (found.ok) this._item = found.value;
    else this._error = found.error.message;
  }

  /** The term the address says is open was already asked to close: one step back, not two. */
  private closedTerm = -1;

  private closeTerm(): void {
    if (this.term < 0 || this.closedTerm === this.term) return;
    this.closedTerm = this.term;
    close(this.href());
  }

  private href(term?: number): string {
    return routeHref({ name: "feed-item", itemId: this.itemId, ...(term === undefined ? {} : { term }) });
  }

  /** ED-12: the next article of the edition, or the way to its end from the last one. */
  private next(): NextInEdition | undefined {
    const place = editionPlace(this.itemId);
    if (!place) return undefined;
    return place.next
      ? {
          href: routeHref({ name: "feed-item", itemId: place.next.id }),
          label: `Дальше в выпуске · ${place.place + 1} из ${place.total}`,
          title: place.next.title,
        }
      : { href: routeHref({ name: "feed", kind: "all", at: "end" }), label: "К концу выпуска", title: "" };
  }

  override render() {
    const item = this._item;
    return html`
      <pna-app-bar heading=${item?.sourceTitle || item?.topicTitle || "Статья"} canGoBack @go-back=${() => goBack()}></pna-app-bar>
      <main>
        ${item
          ? html`<pna-article-view
              exportparts="vt-headline"
              .item=${asDigestItem(item)}
              .kind=${feedKindLabel(item)}
              .byline=${feedKicker(item)}
              .concepts=${item.concepts}
              .buildsOn=${item.buildsOn}
              .sources=${item.sources}
              .note=${item.note ?? ""}
              .terms=${item.terms ?? []}
              .openTerm=${this.term}
              .next=${this.next()}
              @term-open=${(e: CustomEvent<number>) => navigate(this.href(e.detail))}
              @term-close=${() => this.closeTerm()}
              @article-next=${(e: CustomEvent<string>) => replace(e.detail)}
            ></pna-article-view>`
          : this._error
            ? html`<ui-notice tone="error" .message=${this._error}></ui-notice>`
            : html`<ui-notice tone="info" message="Открываем статью…"></ui-notice>`}
      </main>
    `;
  }
}

customElements.define("pna-feed-item-screen", PnaFeedItemScreen);

declare global {
  interface HTMLElementTagNameMap {
    "pna-feed-item-screen": PnaFeedItemScreen;
  }
}
