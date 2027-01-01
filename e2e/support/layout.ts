import type { App, Target } from "@igor-ganov/e2e-toolkit";

interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/*
 * VD-5: the page at twice the text size. The checks read the layout and wait, under the toolkit's rules, until it
 * holds: fonts and late data may still move things for a moment after the text grows.
 */

/** Sets the root text size, as the phone's font scale does; "" goes back to the system size. */
export const textSize = (app: App, size: string): Promise<void> =>
  app.run((value) => {
    document.documentElement.style.fontSize = value;
  }, size);

/** How far the page scrolls sideways, in px. */
const sideways = (app: App): Promise<number> =>
  app.run(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** Headings anywhere on the page, shadow trees included, whose text is cut off; one hidden for screen readers only (a 1 px box) is not on screen to cut. */
const clippedHeadings = (app: App): Promise<number> =>
  app.run(() => {
    const deep = (root: Document | ShadowRoot): Element[] => [
      ...root.querySelectorAll("h1, h2"),
      ...[...root.querySelectorAll("*")].flatMap((el) => (el.shadowRoot ? deep(el.shadowRoot) : [])),
    ];
    return deep(document).filter((heading) => heading.clientWidth > 1 && heading.scrollWidth > heading.clientWidth + 1).length;
  });

/** Waits until nothing scrolls sideways and no heading is cut off. */
export const fitsThePhone = (app: App, where: string): Promise<void> =>
  app.until(`${where}: no sideways scroll, no heading cut off`, async () => (await sideways(app)) === 0 && (await clippedHeadings(app)) === 0);

const overlap = (a: Box, b: Box): boolean => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** Waits until the two targets are both on the page and do not cover each other. */
export const apart = (app: App, what: string, one: Target, other: Target): Promise<void> =>
  app.until(what, async (peek) => {
    const [a, b] = [await peek.rect(one), await peek.rect(other)];
    return a !== undefined && b !== undefined && !overlap(a, b);
  });
