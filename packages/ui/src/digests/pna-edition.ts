import {
  buildEdition,
  editionProgress,
  editionTitle,
  type Edition,
  type FeedItem,
  type FeedStatus,
} from "@pna/core";
import { css, html, LitElement, nothing, type PropertyValues, type TemplateResult } from "lit";
import { emit } from "../events.js";
import { formatCount } from "../format/labels.js";
import { routeHref } from "../routing/route.js";
import { drawnIcon, iconCss } from "../sketch/icons.js";
import { baseCss } from "../styles/tokens.js";
import { briefList, editionStoryCss, leadStory, lessonBlock, story, type StoryContext } from "./edition-story.js";
import { feedStatusLine } from "./feed-item.js";
import "../components/ui-button.js";
import "../components/ui-chip.js";

/*
 * ED, MO: the home feed as today's edition. Russian strings are UI copy.
 * Presentational: it shows the page it is given and announces `feed-refresh`.
 */

/** One place of the edition the section chips lead to. */
interface Place {
  readonly key: string;
  readonly chip: string;
}

/** Runs whose edition already revealed itself: coming back shows it at once (MO-2). */
const revealed = new Set<string>();
/** Runs whose end already played its flourish (MO-5). */
const finished = new Set<string>();

const materials = (n: number): string => formatCount(n, ["материал", "материала", "материалов"]);

const RU_DAY = new Intl.DateTimeFormat("ru-RU", { weekday: "long", day: "numeric", month: "long" });

const dayLine = (instant: string): string => {
  const text = RU_DAY.format(new Date(instant));
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** ED-8: the reader's progress in words, the same for the eye and for a screen reader. */
export const progressText = (read: number, total: number, minutesLeft: number): string =>
  read >= total ? "Выпуск прочитан" : `Прочитано ${read} из ${total} · осталось около ${minutesLeft} мин`;

const motionAllowed = (): boolean => globalThis.matchMedia?.("(prefers-reduced-motion: no-preference)").matches ?? false;

const SHORT_CHIPS: Readonly<Record<string, string>> = { lead: "Главное", lesson: "Урок", brief: "Коротко" };

/** The places in print order: lead, sections with the lesson in the middle, brief. */
const placesOf = (edition: Edition): readonly Place[] => {
  const sections = edition.sections.map((section) => ({ key: `s-${section.key}`, chip: section.title }));
  return [
    ...(edition.lead ? [{ key: "lead", chip: SHORT_CHIPS["lead"] ?? "" }] : []),
    ...sections.slice(0, edition.lessonAfter),
    ...(edition.lesson ? [{ key: "lesson", chip: SHORT_CHIPS["lesson"] ?? "" }] : []),
    ...sections.slice(edition.lessonAfter),
    ...(edition.brief.length > 0 ? [{ key: "brief", chip: SHORT_CHIPS["brief"] ?? "" }] : []),
  ];
};

export class PnaEdition extends LitElement {
  static override properties = {
    items: { type: Array },
    status: { type: Object },
    readIds: { type: Array },
    now: { type: String },
    at: { type: String },
    _current: { state: true },
    _condensed: { state: true },
    _done: { state: true },
  };

  /** The page the server answered, newest run first. */
  declare items: readonly FeedItem[];
  declare status: FeedStatus | undefined;
  /** What this device has read (ED-9). */
  declare readIds: readonly string[];
  /** The moment the edition is worded against (ISO); "" means the device's clock. */
  declare now: string;
  /** ED-12: a place to open the edition at ("end"), or "". */
  declare at: string;
  private declare _current: string;
  private declare _condensed: boolean;
  private declare _done: boolean;

  private observers: IntersectionObserver[] = [];
  private resize: ResizeObserver | undefined;
  /** A chip's scroll is under way: the scroll spy waits until it ends (ED-10). */
  private steering = false;
  private visible = new Map<string, boolean>();

  constructor() {
    super();
    this.items = [];
    this.status = undefined;
    this.readIds = [];
    this.now = "";
    this.at = "";
    this._current = "lead";
    this._condensed = false;
    this._done = false;
  }

  static override styles = [
    baseCss,
    iconCss,
    editionStoryCss,
    css`
      :host {
        display: block;
        --edition-top: 0px;
      }

      /* ---------------------------------------------------------- header -- */

      header {
        position: sticky;
        top: 0;
        z-index: 3;
        padding-top: env(safe-area-inset-top);
        background: var(--pna-bg);
      }

      /* Large text moves the actions to a line of their own instead of over the progress. */
      .bar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--pna-gap-sm);
        min-height: 56px;
        padding: 4px var(--pna-gap-sm) 4px var(--pna-page);
      }

      .titles {
        display: grid;
        flex: 1 1 9rem;
        min-width: 9rem;
      }

      slot[name="actions"] {
        display: flex;
        margin-left: auto;
      }

      .titles > * {
        grid-area: 1 / 1;
        margin: 0;
        align-self: center;
        transition: opacity var(--pna-dur-1) var(--pna-ease-out), transform var(--pna-dur-1) var(--pna-ease-out);
      }

      .progress-text {
        font-size: 0.875rem;
        line-height: 1.35;
        color: var(--pna-text-dim);
      }

      .small-title {
        font-family: var(--pna-head);
        font-stretch: var(--pna-head-stretch);
        font-size: 1.25rem;
        font-weight: 800;
        line-height: 1.2;
        opacity: 0;
        transform: translateY(6px);
        pointer-events: none;
      }

      /* MO-1: the masthead has scrolled away, so the bar carries its small title. */
      /* The incoming line waits for the outgoing one to leave, so the two never show at once. */
      header[data-condensed] .small-title {
        opacity: 1;
        transform: none;
        transition-delay: var(--pna-dur-1);
      }

      header:not([data-condensed]) .progress-text {
        transition-delay: var(--pna-dur-1);
      }

      header[data-condensed] .progress-text {
        opacity: 0;
        transform: translateY(-6px);
      }

      .progress {
        height: 3px;
        margin: 0 var(--pna-page);
        background: var(--pna-line);
        overflow: hidden;
      }

      .progress .fill {
        display: block;
        height: 100%;
        background: var(--pna-spot);
        transform: scaleX(var(--p, 0));
        transform-origin: left;
        transition: transform var(--pna-dur-3) var(--pna-ease-out) var(--pna-dur-2);
      }

      main {
        padding: 0 var(--pna-page) calc(var(--pna-gap-lg) * 2);
      }

      /* -------------------------------------------------------- masthead -- */

      hgroup.mast {
        margin: 0;
        padding: var(--pna-gap) 0 var(--pna-gap-sm);
        text-align: center;
        border-bottom: 3px double var(--pna-rule);
      }

      .mast h1 {
        margin: 0;
        outline: none;
        font-size: 2.4rem;
        line-height: 1;
      }

      .dateline {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 0 var(--pna-gap-sm);
        margin: var(--pna-gap-sm) 0 0;
        padding-top: var(--pna-gap-sm);
        border-top: 1px solid var(--pna-rule);
        font-size: 0.8125rem;
        color: var(--pna-text-dim);
      }

      /* ------------------------------------------------------ contents -- */

      nav.contents {
        position: sticky;
        top: var(--edition-top);
        z-index: 2;
        margin: 0 calc(var(--pna-page) * -1);
        background: var(--pna-bg);
        border-bottom: 1px solid var(--pna-line);
      }

      .row {
        position: relative;
        display: flex;
        padding: 0 var(--pna-page);
        overflow-x: auto;
        scrollbar-width: none;
      }

      .row::-webkit-scrollbar {
        display: none;
      }

      /* MO-8: one bar slides and stretches to the current chip. */
      .indicator {
        position: absolute;
        left: 0;
        bottom: 0;
        width: 100px;
        height: 2px;
        background: var(--pna-spot);
        transform-origin: left;
        transform: translateX(var(--x, 0px)) scaleX(var(--w, 0));
        transition: transform var(--pna-dur-2) var(--pna-ease-out);
        pointer-events: none;
      }

      /* Under a sticky header every heading a chip or Tab reaches stays in sight (WCAG 2.4.12). */
      section,
      article,
      h2,
      a {
        scroll-margin-top: calc(var(--edition-top) + 56px);
      }

      h2 {
        outline: none;
      }

      h2:focus-visible {
        outline: 2px solid var(--pna-text);
        outline-offset: 2px;
      }

      /* -------------------------------------------------------- sections -- */

      section.section {
        padding-top: var(--pna-gap-lg);
      }

      .section-head {
        display: flex;
        align-items: baseline;
        gap: var(--pna-gap-sm);
        padding-bottom: 4px;
        border-bottom: 2px solid var(--pna-rule);
      }

      .section-head h2 {
        margin: 0;
        font-size: 1.2rem;
        line-height: 1.2;
      }

      .section-head .count {
        margin-left: auto;
        font-size: 0.8125rem;
        color: var(--pna-text-dim);
      }

      section.brief {
        margin-top: var(--pna-gap-lg);
      }

      /* ------------------------------------------------------------ end -- */

      section.end {
        margin-top: calc(var(--pna-gap-lg) * 1.5);
        padding: var(--pna-gap-lg) 0;
        text-align: center;
      }

      .end .rules {
        display: grid;
        gap: 3px;
      }

      .end .rules span {
        display: block;
        height: 1px;
        background: var(--pna-rule);
        transition: transform var(--pna-dur-3) var(--pna-ease-out);
      }

      .end .tick {
        display: grid;
        place-items: center;
        margin: var(--pna-gap) auto 0;
        color: var(--pna-spot);
        opacity: 0;
        transform: scale(0.8);
        transition: opacity var(--pna-dur-1) var(--pna-ease-out) var(--pna-dur-1),
          transform var(--pna-dur-1) var(--pna-ease-out) var(--pna-dur-1);
      }

      .end .tick .icon {
        width: 28px;
        height: 28px;
      }

      .end .tick path {
        stroke: currentColor;
      }

      .end[data-done] .tick {
        opacity: 1;
        transform: none;
      }

      /* MO-5: the rules draw from the centre the first time the end comes into view. */
      :host([data-motion]) .end:not([data-done]) .rules span {
        transform: scaleX(0);
      }

      .end h2 {
        margin: var(--pna-gap-sm) 0 0;
        font-size: 1.4rem;
      }

      .end p {
        margin: 4px 0 0;
        font-size: 0.9375rem;
        color: var(--pna-text-dim);
      }

      .end ui-button {
        margin-top: var(--pna-gap-sm);
      }

      section.yesterday,
      section.archive {
        margin-top: var(--pna-gap-lg);
      }

      /* -------------------------------------------------------- reveal -- */

      /* MO-2: hidden only once an observer is there to show it; focus always shows it. */
      :host([data-motion]) [data-reveal]:not([data-shown]):not(:focus-within) {
        opacity: 0;
        transform: translateY(var(--pna-rise));
      }

      :host([data-motion]) [data-reveal] {
        transition: opacity var(--pna-dur-3) var(--pna-ease-out) calc(var(--i, 0) * var(--pna-stagger)),
          transform var(--pna-dur-3) var(--pna-ease-out) calc(var(--i, 0) * var(--pna-stagger));
      }
    `,
  ];

  private readSet(): ReadonlySet<string> {
    return new Set(this.readIds);
  }

  private clock(): Date {
    return this.now ? new Date(this.now) : new Date();
  }

  private edition(): Edition | undefined {
    return buildEdition(this.items, this.readSet());
  }

  override disconnectedCallback(): void {
    this.stopWatching();
    super.disconnectedCallback();
  }

  private stopWatching(): void {
    this.observers.forEach((observer) => observer.disconnect());
    this.observers = [];
    this.resize?.disconnect();
    this.resize = undefined;
  }

  override updated(changed: PropertyValues): void {
    if (changed.has("items")) this.watch();
    if (changed.has("_current") || changed.has("items")) this.placeIndicator();
    if ((changed.has("at") || changed.has("items")) && this.at) void this.goTo(this.at, false);
  }

  private q<E extends Element>(selector: string): E | undefined {
    return this.renderRoot.querySelector<E>(selector) ?? undefined;
  }

  /** Sets up every observer for the edition on screen; all of them, once per page. */
  private watch(): void {
    this.stopWatching();
    const edition = this.edition();
    const header = this.q<HTMLElement>("header");
    if (!edition || !header || typeof IntersectionObserver === "undefined") return;
    this.watchHeader(header);
    this.watchMast();
    this.watchPlaces();
    this.watchEnd(edition.addedAt);
    this.watchReveal(edition.addedAt);
  }

  /** The chips stick under the header, whatever its height at this text size. */
  private watchHeader(header: HTMLElement): void {
    if (typeof ResizeObserver === "undefined") return;
    this.resize = new ResizeObserver(() => {
      this.style.setProperty("--edition-top", `${header.offsetHeight}px`);
      this.placeIndicator();
    });
    this.resize.observe(header);
  }

  private watchMast(): void {
    const mast = this.q("hgroup.mast");
    if (!mast) return;
    const observer = new IntersectionObserver(([entry]) => {
      this._condensed = entry ? !entry.isIntersecting && entry.boundingClientRect.top < 0 : false;
    });
    observer.observe(mast);
    this.observers.push(observer);
  }

  /** ED-10: the chip of the place in view is current; a chip's own scroll is not second-guessed. */
  private watchPlaces(): void {
    const targets = [...this.renderRoot.querySelectorAll<HTMLElement>("[data-place]")];
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => this.visible.set(entry.target.getAttribute("data-place") ?? "", entry.isIntersecting));
        if (this.steering) return;
        const first = targets.find((target) => this.visible.get(target.dataset["place"] ?? ""));
        if (first?.dataset["place"]) this._current = first.dataset["place"];
      },
      { rootMargin: "-140px 0px -45% 0px" },
    );
    targets.forEach((target) => observer.observe(target));
    this.observers.push(observer);
  }

  private watchEnd(run: string): void {
    const end = this.q("section.end");
    if (!end) return;
    if (finished.has(run)) {
      this._done = true;
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      finished.add(run);
      this._done = true;
      observer.disconnect();
    });
    observer.observe(end);
    this.observers.push(observer);
  }

  /** MO-2: each part shows itself once as it comes in; a run seen before shows at once. */
  private watchReveal(run: string): void {
    if (!motionAllowed() || revealed.has(run)) {
      this.removeAttribute("data-motion");
      return;
    }
    revealed.add(run);
    const observer = new IntersectionObserver(
      (entries) =>
        entries
          .filter((entry) => entry.isIntersecting)
          .forEach((entry) => {
            entry.target.setAttribute("data-shown", "");
            observer.unobserve(entry.target);
          }),
      { threshold: 0 },
    );
    this.renderRoot.querySelectorAll("[data-reveal]").forEach((node) => observer.observe(node));
    this.observers.push(observer);
    this.setAttribute("data-motion", "");
  }

  /** MO-8: the bar under the chips follows the current one, which is kept in sight in the row. */
  private placeIndicator(): void {
    const row = this.q<HTMLElement>(".row");
    const chip = this.q<HTMLElement>(`ui-chip[data-key="${this._current}"]`);
    if (!row || !chip) return;
    const inset = 14;
    const width = Math.max(0, chip.offsetWidth - inset * 2);
    row.style.setProperty("--x", `${chip.offsetLeft + inset}px`);
    row.style.setProperty("--w", String(width / 100));
    const left = chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2;
    row.scrollTo?.({ left, behavior: motionAllowed() ? "smooth" : "auto" });
  }

  /** ED-10: scrolls to a place and hands the focus to its heading. */
  private async goTo(key: string, smooth: boolean): Promise<void> {
    await this.updateComplete;
    const target = this.q<HTMLElement>(`[data-place="${key}"]`);
    const heading = target?.querySelector<HTMLElement>("h2");
    if (!target) return;
    this.steering = true;
    if (key !== "end") this._current = key;
    const resume = (): void => {
      this.steering = false;
    };
    globalThis.addEventListener("scrollend", resume, { once: true });
    globalThis.addEventListener("touchstart", resume, { once: true, passive: true });
    target.scrollIntoView({ behavior: smooth && motionAllowed() ? "smooth" : "auto", block: "start" });
    heading?.focus({ preventScroll: true });
  }

  private storyContext(): StoryContext {
    return {
      hrefOf: (item) => routeHref({ name: "feed-item", itemId: item.id }),
      readIds: this.readSet(),
      now: this.clock(),
    };
  }

  private renderHeader(edition: Edition): TemplateResult {
    const { read, total, minutesLeft } = editionProgress(edition.order, this.readSet());
    const text = progressText(read, total, minutesLeft);
    const title = editionTitle(new Date(edition.addedAt).getHours());
    return html`<header ?data-condensed=${this._condensed}>
      <div class="bar">
        <div class="titles">
          <p class="progress-text">${text}</p>
          <p class="small-title truncate" aria-hidden="true">${title} · ${read} из ${total}</p>
        </div>
        <slot name="actions"></slot>
      </div>
      <div
        class="progress"
        role="progressbar"
        aria-label="Прочитано в выпуске"
        aria-valuemin="0"
        aria-valuemax=${total}
        aria-valuenow=${read}
        aria-valuetext=${text}
      >
        <span class="fill" style="--p: ${total > 0 ? read / total : 0}"></span>
      </div>
    </header>`;
  }

  private renderMast(edition: Edition): TemplateResult {
    const title = editionTitle(new Date(edition.addedAt).getHours());
    return html`<hgroup class="mast">
      <h1 tabindex="-1">${title}</h1>
      <p class="dateline">
        <span>${dayLine(edition.addedAt)}</span>
        ${this.status?.edition ? html`<span>№ ${this.status.edition}</span>` : nothing}
        <span>${materials(edition.order.length)}</span>
      </p>
    </hgroup>`;
  }

  private renderContents(places: readonly Place[]): TemplateResult {
    return html`<nav class="contents" aria-label="Разделы выпуска">
      <div class="row">
        ${places.map(
          (place) =>
            html`<ui-chip
              navigation
              data-key=${place.key}
              ?current=${this._current === place.key}
              @click=${() => void this.goTo(place.key, true)}
              >${place.chip}</ui-chip
            >`,
        )}
        <span class="indicator" aria-hidden="true"></span>
      </div>
    </nav>`;
  }

  private renderSection(edition: Edition, index: number, ctx: StoryContext): TemplateResult {
    const section = edition.sections[index];
    if (!section) return html``;
    const id = `s-${section.key}`;
    return html`<section class="section" data-place=${id} aria-labelledby="${id}-h" data-reveal>
      <div class="section-head">
        <h2 id="${id}-h" tabindex="-1">${section.title}</h2>
        <span class="count" aria-hidden="true">${materials(section.stories.length)}</span>
      </div>
      ${section.stories.map((item, i) => story(item, ctx, i))}
    </section>`;
  }

  private renderEnd(): TemplateResult {
    const status = this.status;
    const pending = (status?.pending ?? "none") !== "none";
    return html`<section class="end" data-place="end" aria-labelledby="end-h" ?data-done=${this._done}>
      <div class="rules" aria-hidden="true"><span></span><span></span></div>
      <span class="tick" aria-hidden="true">${drawnIcon("tick")}</span>
      <h2 id="end-h" tabindex="-1">На этом выпуск всё</h2>
      <p class="status" role="status">${status ? feedStatusLine(status, this.clock()) : ""}</p>
      <p>Непрочитанное перейдёт в раздел «Вчера».</p>
      <ui-button
        class="refresh"
        variant="secondary"
        size="sm"
        ?unavailable=${pending || !status}
        @click=${() => emit(this, "feed-refresh", undefined)}
        >Обновить</ui-button
      >
    </section>`;
  }

  private renderYesterday(edition: Edition, ctx: StoryContext): TemplateResult {
    return html`<section class="yesterday" aria-labelledby="yesterday-h">
      <div class="section-head"><h2 id="yesterday-h">Вчера</h2></div>
      ${briefList(edition.yesterday, ctx)}
    </section>`;
  }

  override render() {
    const edition = this.edition();
    if (!edition) return nothing;
    const ctx = this.storyContext();
    const places = placesOf(edition);
    const sections = edition.sections.map((_, i) => i);
    return html`<div class="edition">
      ${this.renderHeader(edition)}
      <main>
        ${[
          this.renderMast(edition),
          this.renderContents(places),
          edition.lead
            ? html`<section class="lead-place" data-place="lead" aria-labelledby="lead-h">
                <h2 id="lead-h" class="visually-hidden" tabindex="-1">Главное</h2>
                ${leadStory(edition.lead, ctx)}
              </section>`
            : nothing,
          ...sections.slice(0, edition.lessonAfter).map((i) => this.renderSection(edition, i, ctx)),
          edition.lesson ? html`<div data-place="lesson">${lessonBlock(edition.lesson.item, edition.lesson.step, ctx)}</div>` : nothing,
          ...sections.slice(edition.lessonAfter).map((i) => this.renderSection(edition, i, ctx)),
          edition.brief.length > 0
            ? html`<section class="brief" data-place="brief" aria-labelledby="brief-h" data-reveal>
                <div class="section-head"><h2 id="brief-h" tabindex="-1">Коротко об остальном</h2></div>
                ${briefList(edition.brief, ctx)}
              </section>`
            : nothing,
          this.renderEnd(),
          edition.yesterday.length > 0 ? this.renderYesterday(edition, ctx) : nothing,
        ]}
        <section class="archive" aria-labelledby="archive-h">
          <div class="section-head"><h2 id="archive-h">Архив ленты</h2></div>
          <slot name="archive"></slot>
        </section>
      </main>
    </div>`;
  }
}

customElements.define("pna-edition", PnaEdition);

declare global {
  interface HTMLElementTagNameMap {
    "pna-edition": PnaEdition;
  }
}
