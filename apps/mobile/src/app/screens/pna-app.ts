import { css, html, LitElement, type TemplateResult } from "lit";
import { routeHref, type Route } from "@pna/ui";
import { currentRoute, goBack, onRouteChange } from "../router.js";
import "./pna-account-screen.js";
import "./pna-article-screen.js";
import "./pna-feed-item-screen.js";
import "./pna-feed-screen.js";
import "./pna-home-screen.js";
import "./pna-lesson-screen.js";
import "./pna-program-screen.js";
import "./pna-recap-screen.js";
import "./pna-recaps-screen.js";
import "./pna-settings-screen.js";
import "./pna-topic-screen.js";
import "./pna-topics-screen.js";
import "@pna/ui";

/**
 * The shell: turns the current route into a screen, and says what the app as a
 * whole is doing — a load in progress, or a failure that is not one screen's.
 */
export class PnaApp extends LitElement {
  static override properties = {
    warning: { type: String },
    status: { type: String },
    _route: { state: true },
  };

  declare warning: string;
  /** Work in progress that is not a fault, such as loading the account. */
  declare status: string;
  private declare _route: Route;
  private stopListening: (() => void) | null = null;
  /** Where each screen was scrolled to, so coming back from an article lands on the same card. */
  private scrolled = new Map<string, number>();

  constructor() {
    super();
    this.warning = "";
    this.status = "";
    this._route = currentRoute();
  }

  static override styles = css`
    :host {
      display: block;
      min-height: 100vh;
    }

    .warning {
      padding: var(--pna-gap-sm) var(--pna-gap);
    }
  `;

  override connectedCallback(): void {
    super.connectedCallback();
    this.stopListening = onRouteChange((route) => {
      this.scrolled.set(routeHref(this._route), globalThis.scrollY ?? 0);
      this._route = route;
      const top = this.scrolled.get(routeHref(route)) ?? 0;
      // The screens inside render after the shell does; by the next frame the page has its real height.
      void this.updateComplete.then(() => requestAnimationFrame(() => globalThis.scrollTo?.({ top })));
    });
  }

  override disconnectedCallback(): void {
    this.stopListening?.();
    this.stopListening = null;
    super.disconnectedCallback();
  }

  private renderScreen(): TemplateResult {
    switch (this._route.name) {
      case "feed":
        return html`<pna-home-screen .route=${this._route}></pna-home-screen>`;
      case "feed-item":
        return html`<pna-feed-item-screen .itemId=${this._route.itemId}></pna-feed-item-screen>`;
      case "topics":
        return html`<pna-topics-screen .closed=${this._route.closed ?? []}></pna-topics-screen>`;
      case "new-topic":
        return html`<pna-topics-screen creating></pna-topics-screen>`;
      case "news":
        return html`<pna-feed-screen .batch=${this._route.batch ?? ""}></pna-feed-screen>`;
      case "topic":
        return html`<pna-topic-screen .route=${this._route} @go-back=${() => goBack()}></pna-topic-screen>`;
      case "program":
        return html`<pna-program-screen .programId=${this._route.programId}></pna-program-screen>`;
      case "lesson":
        return html`<pna-lesson-screen
          .lessonId=${this._route.lessonId}
          ?quiz=${this._route.quiz === true}
        ></pna-lesson-screen>`;
      case "article":
        return html`<pna-article-screen
          .digestId=${this._route.digestId}
          .index=${this._route.index}
        ></pna-article-screen>`;
      case "settings":
        return html`<pna-settings-screen></pna-settings-screen>`;
      case "account":
        return html`<pna-account-screen></pna-account-screen>`;
      case "recaps":
        return html`<pna-recaps-screen></pna-recaps-screen>`;
      case "recap":
        return html`<pna-recap-screen .topicId=${this._route.topicId} .year=${this._route.year}></pna-recap-screen>`;
    }
  }

  override render() {
    return html`
      <div class="app">
        ${this.warning
          ? html`<div class="warning">
              <ui-notice tone="error" .message=${this.warning}></ui-notice>
            </div>`
          : null}
        ${this.status
          ? html`<div class="warning">
              <ui-notice tone="info" .message=${this.status}></ui-notice>
            </div>`
          : null}
        ${this.renderScreen()}
      </div>
    `;
  }
}

customElements.define("pna-app", PnaApp);
