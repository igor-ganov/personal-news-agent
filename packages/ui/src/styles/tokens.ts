import { css } from "lit";

/**
 * Design tokens, declared once on `:root` by the host page and consumed by every
 * component through `var(--pna-*)`. Components never hard-code a colour, so the
 * theme switches with the system without a single conditional in a component.
 *
 * The look is a broadsheet (specs/morning-edition, VD): black ink on paper, one
 * red spot colour, rules instead of cards, a condensed serif for headlines and a
 * book face for text. Sizes are rem from a 100 % root, so the system font size
 * scales the whole app.
 */
export const tokensCss = `
:root {
  color-scheme: light dark;

  --pna-bg: #f7f5f0;
  --pna-surface: #f7f5f0;
  /* The one filled box of a page: the lesson of the edition. */
  --pna-surface-2: #efebe2;
  /* Field and control borders carry meaning: at least 3:1. */
  --pna-border: #6f6a62;
  /* Decorative hairlines between stories. */
  --pna-line: #cfc9bd;
  /* Rules that structure the page: masthead, section heads. */
  --pna-rule: #1d1c1a;
  --pna-text: #1d1c1a;
  /* 7:1 on the paper and on the lesson box. */
  --pna-text-dim: #4c4a45;
  --pna-accent: #1d1c1a;
  --pna-accent-text: #f7f5f0;
  /* The one red of the paper: kicker topics, the current section, the lesson rule, progress. */
  --pna-spot: #91241c;
  /* Handwritten notes in the margin. */
  --pna-note: #7e3412;
  /* The highlighter under an explained term; only ink text sits on it. */
  --pna-mark: #f1e3b5;
  --pna-scrim: rgba(29, 28, 26, 0.32);
  --pna-danger: #8c231c;
  --pna-ok: #1f5230;
  --pna-warn: #5c4100;

  --pna-radius: 0;
  --pna-radius-sm: 2px;
  --pna-gap: 12px;
  --pna-gap-sm: 8px;
  --pna-gap-lg: 24px;
  --pna-page: 16px;

  --pna-font: "Literata Variable", Georgia, "Times New Roman", serif;
  --pna-head: "Noto Serif Variable", "Noto Serif", Georgia, serif;
  /* The condensed cut of the headline face (its wdth axis). */
  --pna-head-stretch: 62.5%;
  --pna-hand: "Caveat", "Segoe Print", cursive;
  --pna-mono: ui-monospace, SFMono-Regular, "SF Mono", Menlo, monospace;

  --pna-tap: 44px;

  /* Motion (MO-9): short, eased out, and zero when the reader asks for less motion. */
  --pna-dur-press: 80ms;
  --pna-dur-release: 180ms;
  --pna-dur-1: 180ms;
  --pna-dur-2: 250ms;
  --pna-dur-3: 320ms;
  --pna-ease-out: cubic-bezier(0.2, 0.8, 0.2, 1);
  --pna-ease-in: cubic-bezier(0.4, 0, 1, 1);
  --pna-rise: 12px;
  --pna-stagger: 50ms;
}

@media (prefers-color-scheme: dark) {
  :root {
    /* The same paper at night: warm graphite, pale ink, a coral spot. */
    --pna-bg: #191816;
    --pna-surface: #191816;
    --pna-surface-2: #23211e;
    --pna-border: #9a9387;
    --pna-line: #45413a;
    --pna-rule: #efeae0;
    --pna-text: #efeae0;
    --pna-text-dim: #b3ac9f;
    --pna-accent: #efeae0;
    --pna-accent-text: #191816;
    --pna-spot: #f19383;
    --pna-note: #f0a47a;
    --pna-mark: #4a3f22;
    --pna-scrim: rgba(0, 0, 0, 0.5);
    --pna-danger: #f59c8c;
    --pna-ok: #8fc49c;
    --pna-warn: #e0b45a;
  }
}

@media (prefers-reduced-motion: reduce) {
  :root {
    --pna-dur-press: 0ms;
    --pna-dur-release: 0ms;
    --pna-dur-1: 0ms;
    --pna-dur-2: 0ms;
    --pna-dur-3: 0ms;
    --pna-rise: 0px;
    --pna-stagger: 0ms;
  }
}

/* Inherited into every shadow root: native sliders and checkboxes take the ink. */
html {
  accent-color: var(--pna-text);
  font-size: 100%;
}

html, body {
  margin: 0;
  padding: 0;
  background: var(--pna-bg);
  color: var(--pna-text);
  font-family: var(--pna-font);
  line-height: 1.5;
  -webkit-text-size-adjust: 100%;
  overscroll-behavior-y: none;
}

body {
  padding-bottom: env(safe-area-inset-bottom);
}

/* MO-4: a story's headline travels into the article title; the rest cross-fades. The name is given
   here, in the document, because Chrome ignores one a shadow tree sets on its own elements. */
pna-app::part(vt-headline) {
  view-transition-name: pna-headline;
}

::view-transition-group(pna-headline) {
  animation-duration: var(--pna-dur-3);
  animation-timing-function: var(--pna-ease-out);
}

::view-transition-old(pna-headline),
::view-transition-new(pna-headline) {
  height: 100%;
  object-fit: none;
  object-position: left top;
}

::view-transition-old(root) {
  animation: var(--pna-dur-1) var(--pna-ease-in) both pna-vt-out;
}

/* The new screen comes in once the old one is mostly gone: never two pages on top of each other. */
::view-transition-new(root) {
  animation: var(--pna-dur-2) var(--pna-ease-out) var(--pna-dur-press) both pna-vt-in;
}

@keyframes pna-vt-out {
  to {
    opacity: 0;
  }
}

@keyframes pna-vt-in {
  from {
    opacity: 0;
    transform: translateY(var(--pna-rise));
  }
}
`;

/** Base rules shared by every component's shadow root. */
export const baseCss = css`
  :host {
    box-sizing: border-box;
    font-family: var(--pna-font);
    color: var(--pna-text);
  }

  *,
  *::before,
  *::after {
    box-sizing: inherit;
  }

  .dim {
    color: var(--pna-text-dim);
  }

  .row {
    display: flex;
    align-items: center;
    gap: var(--pna-gap-sm);
  }

  .col {
    display: flex;
    flex-direction: column;
    gap: var(--pna-gap-sm);
  }

  .grow {
    flex: 1;
    min-width: 0;
  }

  .small {
    font-size: 0.85rem;
  }

  /* Headlines are set in the condensed serif of the paper, every screen alike. */
  h1,
  h2,
  h3,
  .head {
    font-family: var(--pna-head);
    font-stretch: var(--pna-head-stretch);
    font-weight: 800;
    overflow-wrap: anywhere;
    text-wrap: balance;
  }

  /* A section label: a small section head over a 2px rule, never spaced capitals. */
  .label {
    margin: 0 0 var(--pna-gap-sm);
    padding-bottom: 2px;
    border-bottom: 2px solid var(--pna-rule);
    font-family: var(--pna-head);
    font-stretch: var(--pna-head-stretch);
    font-size: 1.1rem;
    font-weight: 800;
    line-height: 1.25;
    color: var(--pna-text);
  }

  /* A slider is a pencil line with a round handle big enough for a thumb. */
  input[type="range"] {
    -webkit-appearance: none;
    appearance: none;
    height: var(--pna-tap);
    margin: 0;
    background: transparent;
    cursor: pointer;
  }

  input[type="range"]::-webkit-slider-runnable-track {
    height: 2px;
    border-radius: 1px;
    background: var(--pna-text-dim);
  }

  input[type="range"]::-moz-range-track {
    height: 2px;
    background: var(--pna-text-dim);
  }

  input[type="range"]::-webkit-slider-thumb {
    -webkit-appearance: none;
    width: 28px;
    height: 28px;
    margin-top: -13px;
    border: 2px solid var(--pna-text);
    border-radius: 50%;
    background: var(--pna-bg);
  }

  input[type="range"]::-moz-range-thumb {
    width: 24px;
    height: 24px;
    border: 2px solid var(--pna-text);
    border-radius: 50%;
    background: var(--pna-bg);
  }

  input[type="range"]:focus-visible {
    outline: 2px solid var(--pna-text);
    outline-offset: 2px;
  }

  /* Read by a screen reader, not shown. */
  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .truncate {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;
