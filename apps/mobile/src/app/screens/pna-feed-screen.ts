import { digestTaskKey, generateFeed } from "@pna/app";
import { feedBatches, feedSince, instantOf } from "@pna/core";
import { routeHref } from "@pna/ui";
import { css, html } from "lit";
import { ConnectedElement } from "../context.js";
import { goBack, replace } from "../router.js";
import "@pna/ui";

/**
 * The common feed: asks every topic for its news since one moment, then shows
 * them merged. The gathering being read comes from the address (`#/news/<batch>`).
 */
export class PnaFeedScreen extends ConnectedElement {
  static override properties = {
    batch: { type: String },
  };

  /** An older gathering being read; "" means the newest. */
  declare batch: string;

  constructor() {
    super();
    this.batch = "";
  }

  static override styles = css`
    :host {
      display: block;
    }

    main {
      padding: var(--pna-gap) var(--pna-gap) calc(var(--pna-gap-lg) * 2);
    }
  `;

  override render() {
    const state = this.ctx.store.getState();
    const topics = Object.values(state.topics);
    const keys = topics.map((topic) => digestTaskKey(topic.id));
    const running = keys.filter((key) => this.isBusy(key));
    const titles = Object.fromEntries(topics.map((topic) => [topic.id, topic.title]));

    return html`
      <pna-app-bar heading="Новости по темам" canGoBack @go-back=${() => goBack()}></pna-app-bar>
      <main>
        <pna-feed-panel
          .batches=${feedBatches(state.digests)}
          .topicTitles=${titles}
          .since=${feedSince(state.digests, this.ctx.deps.clock.now())}
          ?busy=${running.length > 0}
          .running=${running.length}
          .total=${topics.length}
          .startedAt=${running.map((key) => this.taskSince(key)).sort()[0] ?? ""}
          .error=${keys.map((key) => this.taskError(key)).find((message) => message.length > 0) ?? ""}
          .selected=${this.batch}
          @feed-select=${(e: CustomEvent<string>) =>
            replace(routeHref(e.detail ? { name: "news", batch: e.detail } : { name: "news" }))}
          @feed-request=${(e: CustomEvent<string>) => {
            // The new feed shows as soon as it lands: nothing older stays pinned.
            replace(routeHref({ name: "news" }));
            void generateFeed(this.ctx, instantOf(e.detail));
          }}
        ></pna-feed-panel>
      </main>
    `;
  }
}

customElements.define("pna-feed-screen", PnaFeedScreen);

declare global {
  interface HTMLElementTagNameMap {
    "pna-feed-screen": PnaFeedScreen;
  }
}
