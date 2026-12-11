import { parseRoute, type Route } from "@pna/ui";

/**
 * Hash routing.
 *
 * The app is one static page loaded from disk in a WebView, so the hash is the
 * only navigation mechanism that works without a server — and it makes the
 * Android back button behave, because each navigation is a history entry.
 *
 * Everything a screen has open lives in the hash path, so a reload, Back or a
 * restored app lands on exactly what was on screen.
 */
export const currentRoute = (): Route => parseRoute(globalThis.location?.hash ?? "");

const here = (): string => globalThis.location.hash || "#/";

const normalise = (href: string): string => (href.startsWith("#") ? href : `#${href}`);

/** The entry each navigation records: where it came from, so closing it can step back. */
interface Entry {
  readonly from: string;
}

const isEntry = (state: unknown): state is Entry =>
  typeof state === "object" && state !== null && typeof Reflect.get(state, "from") === "string";

/** `pushState` and `replaceState` are silent; the app listens for hash changes. */
const announce = (): void => {
  globalThis.dispatchEvent(new HashChangeEvent("hashchange"));
};

/** Opens `href` as a new history entry. */
export const navigate = (href: string): void => {
  const target = normalise(href);
  if (here() === target) return;
  const entry: Entry = { from: here() };
  globalThis.history.pushState(entry, "", target);
  announce();
};

/**
 * Moves to `href` without a new history entry: for refinements inside one
 * screen (a period, an older digest), so Back leaves the screen instead of
 * stepping through every choice made on it.
 */
export const replace = (href: string): void => {
  const target = normalise(href);
  if (here() === target) return;
  globalThis.history.replaceState(globalThis.history.state, "", target);
  announce();
};

/**
 * Closes what is open and returns to `href`: one step back when that is where
 * the user came from, otherwise in place — a form opened from a link or after a
 * reload closes without leaving a duplicate entry behind it.
 */
export const close = (href: string): void => {
  const state: unknown = globalThis.history.state;
  if (isEntry(state) && state.from === normalise(href)) globalThis.history.back();
  else replace(href);
};

/**
 * Moves to `href` as the same history entry the screen started with: entries
 * pushed inside the screen (`screen` is the prefix all its addresses share,
 * such as an open form) are stepped back over first. Switching tabs after
 * opening a form thus leaves one entry, and Back leaves the screen.
 */
export const replaceWithin = (href: string, screen: string): void => {
  const state: unknown = globalThis.history.state;
  if (!isEntry(state) || !state.from.startsWith(screen)) {
    replace(href);
    return;
  }
  globalThis.addEventListener("popstate", () => replace(href), { once: true });
  globalThis.history.back();
};

/** Steps back to where the user came from; opened cold, with nowhere to step back to, goes to `fallback`. */
export const goBack = (fallback = "#/"): void => {
  if (globalThis.history.length > 1) globalThis.history.back();
  else navigate(fallback);
};

export const onRouteChange = (listener: (route: Route) => void): (() => void) => {
  const handler = (): void => listener(currentRoute());
  globalThis.addEventListener("hashchange", handler);
  return () => globalThis.removeEventListener("hashchange", handler);
};
