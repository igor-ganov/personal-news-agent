import { addTopic, digestTaskKey, generateDigest, type AppError } from "@pna/app";
import { buildTree, dayNews, type DayNews, type TopicId } from "@pna/core";
import { routeHref, type TopicFormValue } from "@pna/ui";
import { css, html, type PropertyValues } from "lit";
import { ConnectedElement } from "../context.js";
import { close, navigate, replace } from "../router.js";
import { NO_SETUP, setupAsker, type SetupView } from "../setup-view.js";
import "@pna/ui";

/**
 * The root screen: every topic the user follows, and the way to add one.
 * The open form (`#/new`) and the folded branches (`#/?closed=`) come from the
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

  static override styles = css`
    :host {
      display: block;
    }

    main {
      padding: var(--pna-gap);
    }

  `;

  private save(value: TopicFormValue): void {
    const result = addTopic(this.ctx, {
      parentId: null,
      title: value.title,
      brief: value.brief,
      level: value.level,
      excludes: value.excludes,
      focusAreas: value.focusAreas,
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

  /** Today for every topic, as the list and the day summary show it. */
  private today(): Readonly<Record<TopicId, DayNews>> {
    const state = this.ctx.store.getState();
    const now = this.ctx.deps.clock.now();
    return Object.fromEntries(
      Object.keys(state.topics).map((id) => [id, dayNews(state.digests, id as TopicId, now)]),
    ) as Record<TopicId, DayNews>;
  }

  private gathering(): readonly TopicId[] {
    return (Object.keys(this.ctx.store.getState().topics) as TopicId[]).filter((id) =>
      this.isBusy(digestTaskKey(id, "day")),
    );
  }

  /** Asks the server for the day of every topic that has none yet and is not already asked. */
  private collectToday(): void {
    const today = this.today();
    const busy = new Set(this.gathering());
    (Object.keys(today) as TopicId[])
      .filter((id) => today[id]?.kind === "missing" && !busy.has(id))
      .forEach((topicId) => void generateDigest(this.ctx, { topicId, period: "day" }));
  }

  override render() {
    const state = this.ctx.store.getState();
    const tree = buildTree(state.topics);
    const today = this.today();
    const ready = Object.values(today).filter((news) => news.kind === "ready").length;

    return html`
      <pna-app-bar
        heading=${this.creating ? "Новая тема" : "Мои темы"}
        ?canGoBack=${this.creating}
        @go-back=${this.closeForm}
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
                    .total=${Object.keys(today).length}
                    .ready=${ready}
                    .running=${this.gathering().length}
                    @today-collect=${() => this.collectToday()}
                  ></pna-today>`
                : null}
              <pna-topic-tree
                .nodes=${tree}
                .today=${today}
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
