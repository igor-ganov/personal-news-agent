import { loadFeed, refreshFeed, watchFeedProfile, type FeedPage, type FeedQuery } from "@pna/app";
import type { AppContext } from "@pna/app";
import { buildEdition, feedProfile, instantOf, rootTopics, type FeedItem, type FeedStatus } from "@pna/core";
import { HOME, routeHref, type FeedFilter, type FeedRoute } from "@pna/ui";
import { css, html, type PropertyValues, type TemplateResult } from "lit";
import { ConnectedElement } from "../context.js";
import { onReading, readIds } from "../reading.js";
import { navigate, replace } from "../router.js";
import "@pna/ui";

/** How often an open feed looks again while a run is ordered or running. */
const PENDING_POLL_MS = 60_000;

/**
 * The last page shown for each address, kept for as long as the app runs: back
 * from an article, or a filter tapped twice, shows the feed at once while the
 * server is asked again.
 */
const shown = new Map<string, FeedPage>();

/** Finds an item the feed already showed, so an article opens without a round trip. */
export const shownItem = (id: string) =>
  [...shown.values()].flatMap((page) => page.items).find((item) => item.id === id);

/** ED-12: where an item stands in the edition the home last showed, and what follows it. */
export interface EditionPlace {
  /** 1-based place of the item in reading order. */
  readonly place: number;
  readonly total: number;
  readonly next?: FeedItem;
}

export const editionPlace = (id: string): EditionPlace | undefined => {
  const page = shown.get(routeHref(HOME));
  const order = page ? (buildEdition(page.items, new Set(readIds()))?.order ?? []) : [];
  const index = order.findIndex((item) => item.id === id);
  if (index < 0) return undefined;
  const next = order[index + 1];
  return { place: index + 1, total: order.length, ...(next ? { next } : {}) };
};

/**
 * ED-12: loads the edition's page when an article is opened first (a reload on `#/f/<id>`), so the article still
 * knows its place and what follows it. True once the page is there.
 */
export const loadEditionPage = async (ctx: AppContext): Promise<boolean> => {
  if (shown.has(routeHref(HOME))) return true;
  const page = await loadFeed(ctx, {});
  if (page.ok && !shown.has(routeHref(HOME))) shown.set(routeHref(HOME), page.value);
  return page.ok;
};

const unfiltered = (route: FeedRoute): boolean => route.kind === "all" && !route.topic && !route.since;

/** The first moment of a `YYYY-MM-DD` day in the device's zone, as the server filters by it. */
const dayStartLocal = (day: string) => instantOf(new Date(`${day}T00:00:00`));

const queryOf = (route: FeedRoute): FeedQuery => ({
  ...(route.kind === "all" ? {} : { kind: route.kind }),
  ...(route.topic ? { topic: route.topic } : {}),
  ...(route.since ? { since: dayStartLocal(route.since) } : {}),
});

/**
 * FD-6: the home screen. Loads the feed the address names, keeps the last page
 * in memory, orders a run on «Обновить», and looks again while one is pending
 * or when the server took new interests from a sync.
 */
export class PnaHomeScreen extends ConnectedElement {
  static override properties = {
    route: { type: Object },
    _page: { state: true },
    _loading: { state: true },
    _error: { state: true },
  };

  declare route: FeedRoute;
  private declare _page: FeedPage | undefined;
  private declare _loading: boolean;
  private declare _error: string;
  private stopWatching: () => void = () => undefined;
  private stopReading: () => void = () => undefined;
  private poll: ReturnType<typeof setInterval> | undefined;

  constructor() {
    super();
    this.route = { name: "feed", kind: "all" };
    this._page = undefined;
    this._loading = false;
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

  /** Coming back to the app after a while shows what the coworker brought meanwhile. */
  private readonly onVisible = (): void => {
    if (globalThis.document?.visibilityState === "visible") void this.load();
  };

  override connectedCallback(): void {
    super.connectedCallback();
    globalThis.document?.addEventListener("visibilitychange", this.onVisible);
    this.stopWatching = watchFeedProfile(this.ctx, () => void this.load());
    this.stopReading = onReading(() => this.requestUpdate());
    this.poll = setInterval(() => {
      if (this.isPending() && globalThis.document?.visibilityState !== "hidden") void this.load();
    }, PENDING_POLL_MS);
  }

  override disconnectedCallback(): void {
    globalThis.document?.removeEventListener("visibilitychange", this.onVisible);
    this.stopWatching();
    this.stopReading();
    if (this.poll !== undefined) clearInterval(this.poll);
    super.disconnectedCallback();
  }

  override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("route")) {
      // The edition opened at its end is the same page as the edition.
      this._page = shown.get(routeHref({ ...this.route, at: undefined }));
      void this.load();
    }
  }

  private isPending(): boolean {
    return (this._page?.status.pending ?? "none") !== "none";
  }

  private key(): string {
    const { at: _place, ...route } = this.route;
    return routeHref(route);
  }

  private async load(): Promise<void> {
    const key = this.key();
    this._loading = true;
    const page = await loadFeed(this.ctx, queryOf(this.route));
    // A filter changed while this was on its way: its own load will answer.
    if (key !== this.key()) return;
    this._loading = false;
    this._error = page.ok ? "" : page.error.message;
    if (!page.ok) return;
    shown.set(key, page.value);
    this._page = page.value;
  }

  private withStatus(status: FeedStatus): void {
    if (this._page) this._page = { ...this._page, status };
  }

  private async refresh(): Promise<void> {
    const ordered = await refreshFeed(this.ctx);
    if (ordered.ok) this.withStatus(ordered.value);
    else this._error = ordered.error.message;
  }

  private actions(edition: boolean): TemplateResult {
    const recaps = () => navigate(routeHref({ name: "recaps" }));
    return html`${edition
        ? html`<ui-icon-button slot="actions" icon="year" label="Итоги года" @click=${recaps}></ui-icon-button>`
        : html`<ui-button slot="actions" variant="ghost" size="sm" @click=${recaps}>Итоги года</ui-button>`}
      ${edition
        ? html`<ui-icon-button
            slot="actions"
            icon="list"
            label="Темы"
            @click=${() => navigate(routeHref({ name: "topics" }))}
          ></ui-icon-button>`
        : html`<ui-button slot="actions" variant="ghost" size="sm" @click=${() => navigate(routeHref({ name: "topics" }))}
            >Темы</ui-button
          >`}
      <ui-icon-button
        slot="actions"
        icon="gear"
        label="Настройки"
        @click=${() => navigate(routeHref({ name: "settings" }))}
      ></ui-icon-button>`;
  }

  override render() {
    const state = this.ctx.store.getState();
    const topics = rootTopics(state.topics).map((topic) => ({ id: topic.id, title: topic.title }));
    const profile = feedProfile(state.topics);
    const items = this._page?.items ?? [];
    const onFilter = (e: CustomEvent<FeedFilter>): void => replace(routeHref({ name: "feed", ...e.detail }));
    const feed = (controlsOnly: boolean) => html`<pna-home-feed
      slot=${controlsOnly ? "archive" : ""}
      ?controls-only=${controlsOnly}
      .items=${items}
      .status=${this._page?.status}
      .topics=${topics}
      .kind=${this.route.kind}
      .topic=${this.route.topic ?? ""}
      .since=${this.route.since ?? ""}
      ?loading=${this._loading && !this._page}
      .error=${this._error}
      ?noTopics=${profile.news.length + profile.learning.length === 0}
      @feed-filter=${onFilter}
      @feed-refresh=${() => void this.refresh()}
    ></pna-home-feed>`;
    // ED-11: the edition is the unfiltered home with something to read; anything else is the plain list.
    if (unfiltered(this.route) && items.length > 0)
      return html`<pna-edition
        exportparts="vt-headline"
        .items=${items}
        .status=${this._page?.status}
        .readIds=${readIds()}
        .at=${this.route.at ?? ""}
        @feed-refresh=${() => void this.refresh()}
        >${this.actions(true)} ${feed(true)}</pna-edition
      >`;
    return html`
      <pna-app-bar heading="Лента">${this.actions(false)}</pna-app-bar>
      <main>${feed(false)}</main>
    `;
  }
}

customElements.define("pna-home-screen", PnaHomeScreen);

declare global {
  interface HTMLElementTagNameMap {
    "pna-home-screen": PnaHomeScreen;
  }
}
