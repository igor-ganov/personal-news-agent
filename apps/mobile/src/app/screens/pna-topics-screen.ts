import { addTopic, digestTaskKey, type AppError } from "@pna/app";
import { buildTree, compileFeed, feedBatches, latestNews, type LatestNews, type TopicId } from "@pna/core";
import { baseCss, pageCss, routeHref, type TopicFormValue } from "@pna/ui";
import { css, html, type PropertyValues } from "lit";
import { ConnectedElement } from "../context.js";
import { close, goBack, navigate, replace } from "../router.js";
import { NO_SETUP, setupAsker, type SetupView } from "../setup-view.js";
import "@pna/ui";

/**
 * Every topic the user follows, and the way to add one (`#/topics`, one tap
 * from the feed). The open form (`#/new`) and the folded branches (`?closed=`) come from the
 * address, so a reload or Back keeps them.
 */
export class PnaTopicsScreen extends ConnectedElement {
  static override properties = {
    creating: { type: Boolean },
    closed: { type: Array },
    _error: { state: true },
    _setup: { state: true },
  };

  declare creating: boolean;
  declare closed: readonly TopicId[];
  private declare _error: string;
  private declare _setup: SetupView;
  private readonly setupFor = setupAsker(this.ctx, (view) => {
    this._setup = view;
  });

  constructor() {
    super();
    this.creating = false;
    this.closed = [];
    this._error = "";
    this._setup = NO_SETUP;
  }

  static override styles = [
    baseCss,
    pageCss,
    css`
      :host {
        display: block;
      }
    `,
  ];

  private save(value: TopicFormValue): void {
    const result = addTopic(this.ctx, {
      parentId: null,
      title: value.title,
      brief: value.brief,
      level: value.level,
      excludes: value.excludes,
      focusAreas: value.focusAreas,
      feed: value.feed,
    });

    if (!result.ok) {
      this._error = (result.error as AppError).message;
      return;
    }
    this._error = "";
    // The new topic takes the form's place in history: Back from it is the list.
    replace(routeHref({ name: "topic", topicId: result.value.id, tab: "news" }));
  }

  /** A form opened afresh starts empty, with nothing proposed from a previous name. */
  override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("creating") && this.creating) {
      this._error = "";
      this.setupFor.reset();
    }
  }

  private readonly openForm = (): void => navigate(routeHref({ name: "new-topic" }));

  private readonly closeForm = (): void => close(routeHref({ name: "topics" }));

  /** What each topic's last gathering holds, for the line under its name. */
  private news(): Readonly<Record<string, LatestNews>> {
    const digests = this.ctx.store.getState().digests;
    return Object.fromEntries(
      Object.values(this.ctx.store.getState().topics).map((topic) => [topic.id, latestNews(digests, topic.id)]),
    );
  }

  private gathering(): number {
    return Object.values(this.ctx.store.getState().topics).filter((topic) => this.isBusy(digestTaskKey(topic.id)))
      .length;
  }

  override render() {
    const state = this.ctx.store.getState();
    const tree = buildTree(state.topics);
    const [lastFeed] = feedBatches(state.digests);

    return html`
      <pna-app-bar
        heading=${this.creating ? "Новая тема" : "Мои темы"}
        canGoBack
        @go-back=${this.creating ? this.closeForm : () => goBack(routeHref({ name: "feed", kind: "all" }))}
      >
        ${this.creating
          ? null
          : html`<ui-pencil-button slot="actions" @click=${this.openForm}>Новая</ui-pencil-button>
              <ui-icon-button
                slot="actions"
                icon="gear"
                label="Настройки"
                @click=${() => navigate(routeHref({ name: "settings" }))}
              ></ui-icon-button>`}
      </pna-app-bar>

      <main>
        ${this.creating
          ? html`<pna-topic-form
              .error=${this._error}
              .setup=${this._setup.setup}
              ?setupBusy=${this._setup.busy}
              .setupError=${this._setup.error}
              @setup-request=${(e: CustomEvent<string>) => void this.setupFor.ask({ kind: "topic", title: e.detail })}
              @topic-save=${(e: CustomEvent<TopicFormValue>) => this.save(e.detail)}
              @topic-cancel=${this.closeForm}
            ></pna-topic-form>`
          : html`<div>
              ${tree.length > 0
                ? html`<pna-today
                    .items=${lastFeed ? compileFeed(lastFeed.digests, {}).length : 0}
                    .gatheredAt=${lastFeed?.window.to ?? ""}
                    .running=${this.gathering()}
                    @feed-open=${() => navigate(routeHref({ name: "news" }))}
                  ></pna-today>`
                : null}
              <pna-topic-tree
                .nodes=${tree}
                .news=${this.news()}
                .collapsed=${this.closed}
                @tree-collapse=${(e: CustomEvent<readonly TopicId[]>) =>
                  replace(routeHref({ name: "topics", closed: e.detail }))}
                @topic-open=${(e: CustomEvent<TopicId>) =>
                  navigate(routeHref({ name: "topic", topicId: e.detail, tab: "news" }))}
                @topic-create=${this.openForm}
              ></pna-topic-tree>
            </div>`}
      </main>
    `;
  }
}

customElements.define("pna-topics-screen", PnaTopicsScreen);
