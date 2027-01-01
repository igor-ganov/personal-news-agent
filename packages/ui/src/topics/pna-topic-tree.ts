import type { LatestNews, TopicId, TopicNode } from "@pna/core";
import { css, html, LitElement, type TemplateResult } from "lit";
import { emit } from "../events.js";
import { formatDateTimeExact, formatNews, formatSubtopics } from "../format/labels.js";
import { drawnIcon, iconCss } from "../sketch/icons.js";
import { pageCss, pressCss } from "../styles/page.js";
import { baseCss } from "../styles/tokens.js";
import "../components/ui-button.js";
import "../components/ui-pencil-button.js";
import "../components/ui-notice.js";

/**
 * The recursive topic tree.
 *
 * Rendering is a plain recursive function rather than a nested component: the
 * tree is small, and one component keeps expand/collapse state in a single place.
 */
export class PnaTopicTree extends LitElement {
  static override properties = {
    nodes: { type: Array },
    selected: { type: String },
    news: { type: Object },
    collapsed: { type: Array },
  };

  declare nodes: readonly TopicNode[];
  declare selected: string;
  /** What each topic's last gathering holds; a topic missing here shows no news line. */
  declare news: Readonly<Partial<Record<string, LatestNews>>>;
  /** Folded branches; the screen keeps them in its address and answers `tree-collapse`. */
  declare collapsed: readonly string[];

  constructor() {
    super();
    this.nodes = [];
    this.selected = "";
    this.news = {};
    this.collapsed = [];
  }

  static override styles = [
    baseCss,
    pageCss,
    pressCss,
    iconCss,
    css`
      :host {
        display: block;
      }

      ul {
        list-style: none;
        margin: 0;
        padding: 0;
      }

      ul ul {
        margin-left: 6px;
        padding-left: 12px;
        border-left: 1px solid var(--pna-line);
      }

      li {
        margin: 0;
      }

      .row {
        display: flex;
        align-items: center;
        gap: 4px;
        border-bottom: 1px solid var(--pna-line);
      }

      .open {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 2px;
        min-height: 48px;
        padding: 10px 0;
        border: none;
        background: none;
        color: inherit;
        font: inherit;
        text-align: left;
        cursor: pointer;
      }

      /* A topic reads as a headline of the paper's index. */
      .title {
        font-family: var(--pna-head);
        font-stretch: var(--pna-head-stretch);
        font-weight: 700;
        font-size: 1.25rem;
        line-height: 1.2;
        overflow-wrap: anywhere;
      }

      ul ul .title {
        font-size: 1.1rem;
      }

      /* The topic open now is the one red of the list. */
      .open[aria-current="true"] .title {
        font-weight: 800;
        color: var(--pna-spot);
      }

      .twisty {
        display: grid;
        place-items: center;
        flex: none;
        width: var(--pna-tap);
        min-height: var(--pna-tap);
        border: none;
        background: none;
        color: var(--pna-text-dim);
        cursor: pointer;
      }

      .twisty:focus-visible,
      .open:focus-visible {
        outline: 2px solid var(--pna-text);
        outline-offset: -2px;
      }
    `,
  ];

  private toggle(id: string): void {
    const folded = this.collapsed.includes(id);
    emit<readonly string[]>(this, "tree-collapse", folded ? this.collapsed.filter((other) => other !== id) : [...this.collapsed, id]);
  }

  private renderNode(node: TopicNode): TemplateResult {
    const id = node.topic.id;
    const hasChildren = node.children.length > 0;
    const collapsed = this.collapsed.includes(id);
    const news = this.news[id];
    const meta = [
      news?.kind === "ready"
        ? `${formatNews(news.items)} · ${formatDateTimeExact(news.at)}`
        : news
          ? "Новости ещё не собраны"
          : "",
      hasChildren ? formatSubtopics(node.children.length) : "",
    ].filter((part) => part.length > 0);

    return html`
      <li>
        <div class="row">
          <button
            class="open press"
            aria-current=${this.selected === id ? "true" : "false"}
            @click=${() => emit<TopicId>(this, "topic-open", id)}
          >
            <span class="title">${node.topic.title}</span>
            ${meta.length > 0 ? html`<span class="meta">${meta.join(" · ")}</span>` : null}
          </button>
          ${hasChildren
            ? html`<button
                class="twisty"
                aria-label=${collapsed ? "Развернуть" : "Свернуть"}
                aria-expanded=${collapsed ? "false" : "true"}
                @click=${() => this.toggle(id)}
              >
                ${drawnIcon(collapsed ? "closed" : "open")}
              </button>`
            : null}
        </div>
        ${hasChildren && !collapsed
          ? html`<ul>
              ${node.children.map((child) => this.renderNode(child))}
            </ul>`
          : null}
      </li>
    `;
  }

  override render() {
    if (this.nodes.length === 0) {
      return html`
        <ui-notice tone="empty" message="Тем пока нет. Создайте первую — и укажите, что именно в ней интересно.">
          <ui-pencil-button
            slot="actions"
            @click=${() => emit<TopicId | null>(this, "topic-create", null)}
            >Создать тему</ui-pencil-button
          >
        </ui-notice>
      `;
    }

    return html`<ul>
      ${this.nodes.map((node) => this.renderNode(node))}
    </ul>`;
  }
}

customElements.define("pna-topic-tree", PnaTopicTree);

declare global {
  interface HTMLElementTagNameMap {
    "pna-topic-tree": PnaTopicTree;
  }
}
