import { css, html, LitElement } from "lit";
import { emit } from "../events.js";
import { formatCount, formatDateTimeExact, formatNews } from "../format/labels.js";
import { pageCss } from "../styles/page.js";
import { baseCss } from "../styles/tokens.js";
import "../components/ui-button.js";

const byTopics = (n: number): string => formatCount(n, ["теме", "темам", "темам"]);

/** What the last common feed holds, in one line. */
const summary = (items: number, gatheredAt: string): string =>
  gatheredAt ? `В последней ленте ${formatNews(items)} · ${formatDateTimeExact(gatheredAt)}` : "Новости всех тем в одной ленте";

/**
 * The first thing on the topic list: the common feed — every topic's news in
 * one list — with what its last gathering holds, one tap away.
 */
export class PnaToday extends LitElement {
  static override properties = {
    items: { type: Number },
    gatheredAt: { type: String },
    running: { type: Number },
  };

  /** News in the last feed. */
  declare items: number;
  /** When the last feed was gathered (ISO instant); "" before the first. */
  declare gatheredAt: string;
  /** Topics being gathered for the feed right now. */
  declare running: number;

  constructor() {
    super();
    this.items = 0;
    this.gatheredAt = "";
    this.running = 0;
  }

  static override styles = [
    baseCss,
    pageCss,
    css`
      :host {
        display: block;
        margin-bottom: var(--pna-gap-lg);
      }

      h2 {
        margin-bottom: var(--pna-gap);
      }

      p {
        margin: var(--pna-gap-sm) 0 0;
      }

      ui-button {
        width: 100%;
      }
    `,
  ];

  override render() {
    return html`
      <section aria-labelledby="today">
        <h2 id="today" class="section-head">Новости по темам</h2>
        <ui-button variant="primary" ?busy=${this.running > 0} @click=${() => emit(this, "feed-open", null)}
          >${this.running > 0 ? `Собираю по ${byTopics(this.running)}` : "Открыть новости"}</ui-button
        >
        <p class="meta">
          ${this.running > 0
            ? "Соберётся на сервере — приложение можно закрыть."
            : summary(this.items, this.gatheredAt)}
        </p>
      </section>
    `;
  }
}

customElements.define("pna-today", PnaToday);

declare global {
  interface HTMLElementTagNameMap {
    "pna-today": PnaToday;
  }
}
