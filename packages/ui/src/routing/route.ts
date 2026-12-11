import { DIGEST_PERIODS, type DigestId, type DigestPeriod, type LessonId, type ProgramId, type TopicId } from "@pna/core";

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

/** Every screen the app can be on, as a value — including what is open on it. */
export type Route =
  /** The topic list; `closed` names the branches folded in its tree. */
  | { readonly name: "topics"; readonly closed?: readonly TopicId[] }
  | { readonly name: "new-topic" }
  /** Every topic's news in one feed; `batch` names an older gathering being read. */
  | { readonly name: "feed"; readonly batch?: string }
  | TopicRoute
  | { readonly name: "program"; readonly programId: ProgramId }
  | { readonly name: "lesson"; readonly lessonId: LessonId; readonly quiz?: true }
  /** One item of a digest, by its place in the whole digest. */
  | { readonly name: "article"; readonly digestId: DigestId; readonly index: number }
  | { readonly name: "settings" }
  | { readonly name: "account" };

export const HOME: Route = { name: "topics" };

const isTab = (value: string): value is TopicTab => (TOPIC_TABS as readonly string[]).includes(value);

const isPeriod = (value: string): value is DigestPeriod => (DIGEST_PERIODS as readonly string[]).includes(value);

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
 * topic list rather than rendering an error screen — a bad link should not
 * strand the user. Links from before the tab moved into the path (`?tab=`)
 * still open the tab they named.
 */
export const parseRoute = (hash: string): Route => {
  const clean = hash.replace(/^#/, "").replace(/^\//, "");
  const [path = "", query = ""] = clean.split("?");
  const segments = path.split("/").filter((s) => s.length > 0);
  const [head, id, ...rest] = segments;

  switch (head) {
    case undefined: {
      // Read raw: each id is escaped on its own, so a comma inside one stays escaped.
      const raw = query.split("&").find((pair) => pair.startsWith("closed="))?.slice("closed=".length) ?? "";
      const closed = raw
        .split(",")
        .filter((part) => part.length > 0)
        .map((part) => decodeURIComponent(part) as TopicId);
      return closed.length > 0 ? { name: "topics", closed } : HOME;
    }
    case "new":
      return { name: "new-topic" };
    case "feed":
      return id ? { name: "feed", batch: decodeURIComponent(id) } : { name: "feed" };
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

export const routeHref = (route: Route): string => {
  switch (route.name) {
    case "topics":
      return route.closed && route.closed.length > 0
        ? `#/?closed=${route.closed.map(encodeURIComponent).join(",")}`
        : "#/";
    case "new-topic":
      return "#/new";
    case "feed":
      return route.batch ? `#/feed/${encodeURIComponent(route.batch)}` : "#/feed";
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
  }
};

export const sameRoute = (a: Route, b: Route): boolean => routeHref(a) === routeHref(b);
