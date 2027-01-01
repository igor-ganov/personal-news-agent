import { css } from "lit";

/**
 * The broadsheet page of every screen outside the feed (VD-3, VD-4): a 16px
 * margin, headlines in the condensed face, section heads over a 2px ink rule,
 * rows parted by hairlines, meta lines small and dim. Screens and panels add it
 * after `baseCss`, so a screen never restates the type scale.
 */
export const pageCss = css`
  main {
    padding: var(--pna-gap) var(--pna-page) calc(var(--pna-gap-lg) * 2);
  }

  /* The name of a screen or of the thing it shows. */
  .screen-head {
    margin: var(--pna-gap-sm) 0 var(--pna-gap);
    font-size: 1.75rem;
    line-height: 1.1;
  }

  /* A section of a screen: a small head over the paper's 2px rule. */
  .section-head {
    margin: 0 0 var(--pna-gap-sm);
    padding-bottom: 4px;
    border-bottom: 2px solid var(--pna-rule);
    font-family: var(--pna-head);
    font-stretch: var(--pna-head-stretch);
    font-size: 1.2rem;
    font-weight: 800;
    line-height: 1.2;
    color: var(--pna-text);
  }

  /* Source, date, counts: the small dim line under a headline. */
  .meta {
    font-size: 0.8125rem;
    line-height: 1.4;
    color: var(--pna-text-dim);
  }

  /* One row of a list: a full finger tall, parted from the next by a hairline. */
  .hairline-row {
    min-height: 48px;
    border-bottom: 1px solid var(--pna-line);
  }
`;

/**
 * A press answers at once (MO-3): the row sinks while held and comes back
 * eased; under reduced motion the duration tokens are zero, so it only changes.
 */
export const pressCss = css`
  .press {
    transition: transform var(--pna-dur-release) var(--pna-ease-out);
    -webkit-tap-highlight-color: transparent;
  }

  .press:active:not(:disabled) {
    transform: scale(0.985);
    transition-duration: var(--pna-dur-press);
  }
`;
