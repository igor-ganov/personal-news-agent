import { countByStatus, type Source, type UserSourceDraft } from "@pna/core";
import { css, html, LitElement } from "lit";
import { emit } from "../events.js";
import { formatSources } from "../format/labels.js";
import { baseCss } from "../styles/tokens.js";
import "../components/ui-button.js";
import "../components/ui-field.js";
import "../components/ui-notice.js";
import "../components/ui-task-status.js";
import "./pna-source-item.js";

/**
 * The source list for a topic.
 *
 * Blacklisted sources are collapsed behind a toggle: the user needs them to
 * stay visible enough to undo, but they are not part of the working list.
 */
export class PnaSourceList extends LitElement {
  static override properties = {
    sources: { type: Array },
    busy: { type: Boolean },
    since: { type: String },
    steps: { type: Array },
    error: { type: String },
    showBlocked: { type: Boolean },
    adding: { type: Boolean },
    _title: { state: true },
    _url: { state: true },
  };

  declare sources: readonly Source[];
  declare busy: boolean;
  /** When the running refresh started (ISO instant), for the timer. */
  declare since: string;
  /** What the running search is doing, current step first. */
  declare steps: readonly string[];
  declare error: string;
  /** The blacklist is open; the screen keeps it in its address and answers `source-blocked`. */
  declare showBlocked: boolean;
  /** The form for a source by hand is open; the screen answers `source-form`. */
  declare adding: boolean;
  private declare _title: string;
  private declare _url: string;

  constructor() {
    super();
    this.sources = [];
    this.busy = false;
    this.since = "";
    this.steps = [];
    this.error = "";
    this.showBlocked = false;
    this.adding = false;
    this._title = "";
    this._url = "";
  }

  static override styles = [
    baseCss,
    css`
      :host {
        display: block;
      }

      header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: var(--pna-gap-sm);
        margin-bottom: var(--pna-gap-sm);
      }

      .counts {
        font-size: 0.8125rem;
        color: var(--pna-text-dim);
      }

      .add {
        display: flex;
        flex-direction: column;
        gap: var(--pna-gap-sm);
        /* The one filled box of the screen: the source being added. */
        padding: var(--pna-gap);
        background: var(--pna-surface-2);
        margin-bottom: var(--pna-gap);
      }

      .add-actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: var(--pna-gap-sm);
      }

      .toggle {
        margin-top: var(--pna-gap);
      }
    `,
  ];

  private submitNew(): void {
    emit<UserSourceDraft>(this, "source-add", { title: this._title, url: this._url });
    this._title = "";
    this._url = "";
    emit<boolean>(this, "source-form", false);
  }

  override render() {
    const counts = countByStatus(this.sources);
    const visible = this.sources.filter((s) => s.status !== "blacklisted");
    const blacklisted = this.sources.filter((s) => s.status === "blacklisted");

    return html`
      <div class="sources">
        ${this.busy
          ? html`<ui-task-status
              label="Ищу источники"
              .since=${this.since}
              .steps=${this.steps}
            ></ui-task-status>`
          : html`<header>
              <span class="counts"
                >${formatSources(counts.active)} в работе${counts.muted > 0
                  ? `, приглушено: ${counts.muted}`
                  : ""}</span
              >
              <ui-button size="sm" @click=${() => emit(this, "source-refresh", null)}
                >Обновить список</ui-button
              >
            </header>`}
        ${this.error ? html`<ui-notice tone="error" .message=${this.error}></ui-notice>` : null}

        ${this.adding
          ? html`
              <div class="add">
                <ui-field
                  label="Название"
                  .value=${this._title}
                  @field-input=${(e: CustomEvent<string>) => (this._title = e.detail)}
                ></ui-field>
                <ui-field
                  label="Ссылка"
                  placeholder="https://example.com/feed"
                  input-type="url"
                  .value=${this._url}
                  @field-input=${(e: CustomEvent<string>) => (this._url = e.detail)}
                ></ui-field>
                <div class="add-actions">
                  <ui-button size="sm" @click=${() => emit<boolean>(this, "source-form", false)}>Отмена</ui-button>
                  <ui-button size="sm" variant="primary" @click=${() => this.submitNew()}
                    >Добавить</ui-button
                  >
                </div>
              </div>
            `
          : html`<ui-button size="sm" @click=${() => emit<boolean>(this, "source-form", true)}
              >Добавить свой источник</ui-button
            >`}

        ${visible.length === 0
          ? this.busy
            ? null
            : html`<ui-notice tone="empty" message="Источников пока нет."></ui-notice>`
          : visible.map(
              (source) => html`<pna-source-item .source=${source}></pna-source-item>`,
            )}

        ${blacklisted.length > 0
          ? html`<div class="blacklist">
              <div class="toggle">
                <ui-button
                  size="sm"
                  variant="ghost"
                  @click=${() => emit<boolean>(this, "source-blocked", !this.showBlocked)}
                >
                  ${this.showBlocked ? "Скрыть" : "Показать"} блеклист
                  (${blacklisted.length})
                </ui-button>
              </div>
              ${this.showBlocked
                ? blacklisted.map(
                    (source) => html`<pna-source-item .source=${source}></pna-source-item>`,
                  )
                : null}
            </div>`
          : null}
      </div>
    `;
  }
}

customElements.define("pna-source-list", PnaSourceList);

declare global {
  interface HTMLElementTagNameMap {
    "pna-source-list": PnaSourceList;
  }
}
