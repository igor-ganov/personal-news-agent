import { loadFeedItem } from "@pna/app";
import type { FeedItem } from "@pna/core";
import { asDigestItem, feedKicker, feedKindLabel } from "@pna/ui";
import { css, html, type PropertyValues } from "lit";
import { ConnectedElement } from "../context.js";
import { goBack } from "../router.js";
import { shownItem } from "./pna-home-screen.js";
import "@pna/ui";

/** One item of the feed, read in full (`#/f/<id>`); back returns to the feed as it was filtered. */
export class PnaFeedItemScreen extends ConnectedElement {
  static override properties = {
    itemId: { type: String },
    _item: { state: true },
    _error: { state: true },
  };

  declare itemId: string;
  private declare _item: FeedItem | undefined;
  private declare _error: string;

  constructor() {
    super();
    this.itemId = "";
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
    if (!changed.has("itemId")) return;
    this._item = shownItem(this.itemId);
    this._error = "";
    if (!this._item) void this.load();
  }

  private async load(): Promise<void> {
    const id = this.itemId;
    const found = await loadFeedItem(this.ctx, id);
    if (id !== this.itemId) return;
    if (found.ok) this._item = found.value;
    else this._error = found.error.message;
  }

  override render() {
    const item = this._item;
    return html`
      <pna-app-bar heading=${item?.sourceTitle || item?.topicTitle || "Статья"} canGoBack @go-back=${() => goBack()}></pna-app-bar>
      <main>
        ${item
          ? html`<pna-article-view
              .item=${asDigestItem(item)}
              .kind=${feedKindLabel(item)}
              .byline=${feedKicker(item)}
              .concepts=${item.concepts}
              .buildsOn=${item.buildsOn}
              .sources=${item.sources}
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
