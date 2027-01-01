import {
  DIGEST_PERIODS,
  FEED_KINDS,
  type DigestId,
  type DigestPeriod,
  type FeedKind,
  type LessonId,
  type ProgramId,
  type TopicId,
} from "@pna/core";

export const TOPIC_TABS = ["news", "skills", "sources", "about"] as const;
export type TopicTab = (typeof TOPIC_TABS)[number];

/** A form or list open on a topic tab, kept in the path so a reload or Back returns to it. */
export type TopicAction = "new" | "edit" | "add" | "blocked";

/** What each tab can have open. */
const TAB_ACTIONS: Readonly<Record<TopicTab, readonly TopicAction[]>> = {
  news: [],
  skills: ["new"],
  sources: ["add", "blocked"],
  about: ["edit", "new"],
};

export interface TopicRoute {
  readonly name: "topic";
  readonly topicId: TopicId;
  readonly tab: TopicTab;
  /** News tab: an older digest the user chose; absent means the newest. */
  readonly digestId?: DigestId;
  readonly action?: TopicAction;
}

/** Which kind of feed items to show; "all" mixes them. */
export type FeedKindFilter = "all" | FeedKind;

/** The home feed and every filter on it (FD-6). */
export interface FeedRoute {
  readonly name: "feed";
  readonly kind: FeedKindFilter;
  /** A root topic; absent means every topic. */
  readonly topic?: TopicId;
  /** The first day shown, `YYYY-MM-DD` in the device's zone; absent means from the start. */
  readonly since?: string;
  /** ED-12: the unfiltered edition opened at a place of it (its end); only without filters. */
  readonly at?: EditionPlace;
}

/** The places of the edition an address can open it at. */
export const EDITION_PLACES = ["end"] as const;
export type EditionPlace = (typeof EDITION_PLACES)[number];

/** Every screen the app can be on, as a value — including what is open on it. */
export type Route =
  | FeedRoute
  /** One item of the feed, read in full; `term` is the explained term open over it (NT-5). */
  | { readonly name: "feed-item"; readonly itemId: string; readonly term?: number }
  /** The topic list; `closed` names the branches folded in its tree. */
  | { readonly name: "topics"; readonly closed?: readonly TopicId[] }
  | { readonly name: "new-topic" }
  /** Every topic's own news merged; `batch` names an older gathering being read. */
  | { readonly name: "news"; readonly batch?: string }
  | TopicRoute
  | { readonly name: "program"; readonly programId: ProgramId }
  | { readonly name: "lesson"; readonly lessonId: LessonId; readonly quiz?: true }
  /** One item of a digest, by its place in the whole digest. */
  | { readonly name: "article"; readonly digestId: DigestId; readonly index: number }
  | { readonly name: "settings" }
  | { readonly name: "account" }
  /** The year recaps of every topic (RA-2). */
  | { readonly name: "recaps" }
  /** One topic's recap of a year, read in full (RA-3). */
  | { readonly name: "recap"; readonly topicId: string; readonly year: number };

export const HOME: Route = { name: "feed", kind: "all" };

export const TOPICS: Route = { name: "topics" };

/** The placeholder of a feed filter that is not set. */
const ANY = "all";

const isTab = (value: string): value is TopicTab => (TOPIC_TABS as readonly string[]).includes(value);

const isPeriod = (value: string): value is DigestPeriod => (DIGEST_PERIODS as readonly string[]).includes(value);

const kindOf = (value: string): FeedKindFilter => FEED_KINDS.find((kind) => kind === value) ?? "all";

/** A real calendar date written `YYYY-MM-DD`, or nothing. */
const dayOf = (value: string): string | undefined => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? value : undefined;
};

/** `#/feed/<kind>/<topic>/<since>`, each `all` when not set. */
const feedRoute = ([kind = ANY, topic = ANY, since = ANY]: readonly string[]): FeedRoute => {
  const day = dayOf(since);
  return {
    name: "feed",
    kind: kindOf(kind),
    // A brand from the address: the id is checked against the topics where it is used.
    ...(topic && topic !== ANY ? { topic: decodeURIComponent(topic) as TopicId } : {}),
    ...(day ? { since: day } : {}),
  };
};

/** `#/feed` and `#/feed/<batch>` were the merged news before the feed took the home. */
const feedOrLegacyNews = (segments: readonly string[]): Route => {
  const [batch] = segments;
  if (segments.length >= 2) return feedRoute(segments);
  return batch ? { name: "news", batch: decodeURIComponent(batch) } : { name: "news" };
};

/** The folded branches of the topic tree, from `?closed=`. */
const closedOf = (query: string): readonly TopicId[] =>
  // Read raw: each id is escaped on its own, so a comma inside one stays escaped.
  (query.split("&").find((pair) => pair.startsWith("closed="))?.slice("closed=".length) ?? "")
    .split(",")
    .filter((part) => part.length > 0)
    .map((part) => decodeURIComponent(part) as TopicId);

const RECAPS: Route = { name: "recaps" };

/** `#/recaps/<topicId>/<year>`; anything unreadable is the list. */
const recapRoute = (topicId: string | undefined, year: string | undefined): Route => {
  if (!topicId || !year || !/^\d{4}$/.test(year)) return RECAPS;
  try {
    return { name: "recap", topicId: decodeURIComponent(topicId), year: Number(year) };
  } catch {
    // A broken escape in a typed or pasted address: the list, not a crash.
    return RECAPS;
  }
};

const topicsRoute = (query: string): Route => {
  const closed = closedOf(query);
  return closed.length > 0 ? { name: "topics", closed } : TOPICS;
};

const actionOf = (tab: TopicTab, value: string): TopicAction | undefined =>
  TAB_ACTIONS[tab].find((action) => action === value);

/** The tab's own segments: the digest being read, or an open form. */
const topicRoute = (topicId: TopicId, tab: TopicTab, rest: readonly string[]): TopicRoute => {
  const [first = ""] = rest;
  if (tab === "news") {
    // Links from when news had periods carry one before the digest: skip it.
    const digest = (isPeriod(first) ? rest[1] : first) ?? "";
    return { name: "topic", topicId, tab, ...(digest ? { digestId: decodeURIComponent(digest) as DigestId } : {}) };
  }
  const action = actionOf(tab, first);
  return { name: "topic", topicId, tab, ...(action ? { action } : {}) };
};

/**
 * Parses a location hash into a route. Anything unrecognised falls back to the
 * feed rather than rendering an error screen — a bad link should not strand
 * the user. Links from before the tab moved into the path (`?tab=`)
 * still open the tab they named.
 */
export const parseRoute = (hash: string): Route => {
  const clean = hash.replace(/^#/, "").replace(/^\//, "");
  const [path = "", query = ""] = clean.split("?");
  const segments = path.split("/").filter((s) => s.length > 0);
  const [head, id, ...rest] = segments;

  switch (head) {
    case undefined:
      // Links from when the topic list was the home still open it with its folded branches.
      return closedOf(query).length > 0 ? topicsRoute(query) : HOME;
    case "topics":
      return topicsRoute(query);
    case "new":
      return { name: "new-topic" };
    case "feed":
      return feedOrLegacyNews(segments.slice(1));
    case "f":
      return id
        ? {
            name: "feed-item",
            itemId: decodeURIComponent(id),
            ...(rest[0] === "t" && /^\d+$/.test(rest[1] ?? "") ? { term: Number(rest[1]) } : {}),
          }
        : HOME;
    case "at": {
      const place = EDITION_PLACES.find((one) => one === id);
      return place ? { ...HOME, at: place } : HOME;
    }
    case "news":
      return id ? { name: "news", batch: decodeURIComponent(id) } : { name: "news" };
    case "t": {
      if (!id) return HOME;
      const [tabSegment = "", ...tail] = rest;
      const legacy = new URLSearchParams(query).get("tab") ?? "";
      const tab = isTab(tabSegment) ? tabSegment : isTab(legacy) ? legacy : "news";
      return topicRoute(decodeURIComponent(id) as TopicId, tab, isTab(tabSegment) ? tail : []);
    }
    case "p":
      return id ? { name: "program", programId: decodeURIComponent(id) as ProgramId } : HOME;
    case "l":
      return id
        ? { name: "lesson", lessonId: decodeURIComponent(id) as LessonId, ...(rest[0] === "quiz" ? { quiz: true as const } : {}) }
        : HOME;
    case "a": {
      const place = rest[0] ?? "";
      return id && /^\d+$/.test(place)
        ? { name: "article", digestId: decodeURIComponent(id) as DigestId, index: Number(place) }
        : HOME;
    }
    case "settings":
      return { name: "settings" };
    case "account":
      return { name: "account" };
    case "recaps":
      return recapRoute(id, rest[0]);
    default:
      return HOME;
  }
};

const topicHref = (route: TopicRoute): string => {
  const base = `#/t/${encodeURIComponent(route.topicId)}/${route.tab}`;
  const tail =
    route.tab === "news"
      ? [route.digestId ? encodeURIComponent(route.digestId) : undefined]
      : [route.action];
  return [base, ...tail.filter((part): part is string => Boolean(part))].join("/");
};

const feedHref = (route: FeedRoute): string =>
  route.kind === "all" && !route.topic && !route.since
    ? route.at
      ? `#/at/${route.at}`
      : "#/"
    : `#/feed/${route.kind}/${route.topic ? encodeURIComponent(route.topic) : ANY}/${route.since ?? ANY}`;

export const routeHref = (route: Route): string => {
  switch (route.name) {
    case "feed":
      return feedHref(route);
    case "feed-item":
      return `#/f/${encodeURIComponent(route.itemId)}${route.term === undefined ? "" : `/t/${route.term}`}`;
    case "topics":
      return route.closed && route.closed.length > 0
        ? `#/topics?closed=${route.closed.map(encodeURIComponent).join(",")}`
        : "#/topics";
    case "new-topic":
      return "#/new";
    case "news":
      return route.batch ? `#/news/${encodeURIComponent(route.batch)}` : "#/news";
    case "topic":
      return topicHref(route);
    case "program":
      return `#/p/${encodeURIComponent(route.programId)}`;
    case "lesson":
      return `#/l/${encodeURIComponent(route.lessonId)}${route.quiz ? "/quiz" : ""}`;
    case "article":
      return `#/a/${encodeURIComponent(route.digestId)}/${route.index}`;
    case "settings":
      return "#/settings";
    case "account":
      return "#/account";
    case "recaps":
      return "#/recaps";
    case "recap":
      return `#/recaps/${encodeURIComponent(route.topicId)}/${route.year}`;
  }
};

export const sameRoute = (a: Route, b: Route): boolean => routeHref(a) === routeHref(b);
