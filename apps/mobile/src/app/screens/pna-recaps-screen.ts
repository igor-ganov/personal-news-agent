import { loadRecaps, refreshRecaps, watchFeedProfile, type AppContext } from "@pna/app";
import type { RecapList } from "@pna/core";
import { css, html } from "lit";
import { ConnectedElement } from "../context.js";
import { goBack } from "../router.js";
import "@pna/ui";

/** How often an open list looks again while a recap is still being written. */
const PENDING_POLL_MS = 60_000;

/**
 * The last list shown, kept while the app runs and only for the account it was
 * read for: Back from a recap shows it at once, and a recap opens by its id.
 */
let shown: { readonly accountId: string; readonly list: RecapList } | undefined;

const accountOf = (ctx: AppContext): string => ctx.deps.account?.current()?.account.id ?? "";

const shownList = (ctx: AppContext): RecapList | undefined =>
  shown && shown.accountId === accountOf(ctx) ? shown.list : undefined;

/** The id of a recap the list already told this account, so it opens without asking for the list again. */
export const shownRecapId = (ctx: AppContext, topicId: string, year: number): string | undefined =>
  shownList(ctx)?.recaps.find((entry) => entry.topicId === topicId && entry.year === year)?.id;

/** RA-2: the year recaps of every topic (`#/recaps`). */
export class PnaRecapsScreen extends ConnectedElement {
  static override properties = {
    _list: { state: true },
    _loading: { state: true },
    _error: { state: true },
  };

  private declare _list: RecapList | undefined;
  private declare _loading: boolean;
  private declare _error: string;
  private stopWatching: () => void = () => undefined;
  private poll: ReturnType<typeof setInterval> | undefined;

  constructor() {
    super();
    this._list = undefined;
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

  /** Coming back to the app after a while shows what the coworker wrote meanwhile. */
  private readonly onVisible = (): void => {
    if (globalThis.document?.visibilityState === "visible") void this.load();
  };

  override connectedCallback(): void {
    super.connectedCallback();
    globalThis.document?.addEventListener("visibilitychange", this.onVisible);
    // A profile that reached the server may bring topics the list does not have yet.
    this.stopWatching = watchFeedProfile(this.ctx, () => void this.load());
    this.poll = setInterval(() => {
      if (this.isPending() && globalThis.document?.visibilityState !== "hidden") void this.load();
    }, PENDING_POLL_MS);
    this._list = shownList(this.ctx);
    // Opening the section orders the next missing recap at once, instead of waiting for the hourly tick.
    void this.load(true);
  }

  override disconnectedCallback(): void {
    globalThis.document?.removeEventListener("visibilitychange", this.onVisible);
    this.stopWatching();
    if (this.poll !== undefined) clearInterval(this.poll);
    super.disconnectedCallback();
  }

  override firstUpdated(): void {
    void this.renderRoot.querySelector("pna-app-bar")?.focusHeading();
  }

  private isPending(): boolean {
    return (this._list?.recaps ?? []).some((entry) => entry.status !== "ready");
  }

  private async load(order = false): Promise<void> {
    this._loading = true;
    const listed = await (order ? refreshRecaps(this.ctx) : loadRecaps(this.ctx));
    this._loading = false;
    this._error = listed.ok ? "" : listed.error.message;
    if (!listed.ok) return;
    shown = { accountId: accountOf(this.ctx), list: listed.value };
    this._list = listed.value;
  }

  override render() {
    const year = this._list?.year;
    return html`
      <pna-app-bar heading=${year ? `Итоги ${year} года` : "Итоги года"} canGoBack @go-back=${() => goBack()}></pna-app-bar>
      <main>
        <pna-recap-list
          .year=${year ?? 0}
          .entries=${this._list?.recaps ?? []}
          ?loading=${this._loading && !this._list}
          .error=${this._error}
        ></pna-recap-list>
      </main>
    `;
  }
}

customElements.define("pna-recaps-screen", PnaRecapsScreen);

declare global {
  interface HTMLElementTagNameMap {
    "pna-recaps-screen": PnaRecapsScreen;
  }
}
