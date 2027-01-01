import { articleAt, type DigestId } from "@pna/core";
import { routeHref } from "@pna/ui";
import { css, html } from "lit";
import { ConnectedElement } from "../context.js";
import { goBack } from "../router.js";
import "@pna/ui";

/** One news item of a digest, read in full. */
export class PnaArticleScreen extends ConnectedElement {
  static override properties = {
    digestId: { type: String },
    index: { type: Number },
  };

  declare digestId: DigestId;
  declare index: number;

  static override styles = css`
    :host {
      display: block;
    }

    main {
      padding: var(--pna-gap) var(--pna-gap) calc(var(--pna-gap-lg) * 2);
    }
  `;

  override render() {
    const open = articleAt(this.ctx.store.getState().digests, this.digestId, this.index);
    // Back returns to the feed the article was opened from, a topic's or the common one;
    // opened cold, it lands on the topic's news.
    const back = (): void =>
      goBack(open ? routeHref({ name: "topic", topicId: open.digest.topicId, tab: "news" }) : routeHref({ name: "topics" }));

    return html`
      <pna-app-bar heading=${open?.item.sourceTitle || "Статья"} canGoBack @go-back=${back}></pna-app-bar>
      <main>
        ${open
          ? html`<pna-article-view .item=${open.item}></pna-article-view>`
          : html`<ui-notice tone="error" message="Статья не найдена — выпуск мог обновиться"></ui-notice>`}
      </main>
    `;
  }
}

customElements.define("pna-article-screen", PnaArticleScreen);

declare global {
  interface HTMLElementTagNameMap {
    "pna-article-screen": PnaArticleScreen;
  }
}
