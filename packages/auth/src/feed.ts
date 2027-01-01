import {
  ARTICLE_BLOCK_KINDS,
  err,
  FEED_KINDS,
  instantOf,
  LEARNING_FORMATS,
  ok,
  type ArticleBlock,
  type FeedItem,
  type FeedKind,
  type FeedProfile,
  type FeedSource,
  type FeedStatus,
  type FeedTerm,
  type Instant,
  type Result,
} from "@pna/core";
import { authError, type AuthError } from "./errors.js";
import type { Transport } from "./transport.js";

/**
 * The feed the server builds for the account (FD-5, FD-8).
 *
 * Everything the server answers is untrusted JSON; it is read once, here, into
 * the domain's `FeedItem` and `FeedStatus`, and anything malformed is dropped
 * rather than passed on half-typed.
 */
export interface FeedQuery {
  readonly kind?: FeedKind;
  /** A root topic's id. */
  readonly topic?: string;
  /** Items added at or after this instant. */
  readonly since?: Instant;
  /** Items added before this instant (the next page). */
  readonly before?: Instant;
}

export interface FeedPage {
  readonly items: readonly FeedItem[];
  readonly status: FeedStatus;
}

export interface FeedClient {
  putProfile(token: string, profile: FeedProfile): Promise<Result<FeedStatus, AuthError>>;
  list(token: string, query: FeedQuery): Promise<Result<FeedPage, AuthError>>;
  item(token: string, id: string): Promise<Result<FeedItem, AuthError>>;
  refresh(token: string): Promise<Result<FeedStatus, AuthError>>;
}

type Fields = Readonly<Record<string, unknown>>;

const isFields = (value: unknown): value is Fields => Boolean(value) && typeof value === "object" && !Array.isArray(value);

const text = (value: unknown): string => (typeof value === "string" ? value : "");

const texts = (value: unknown): readonly string[] =>
  Array.isArray(value) ? value.filter((one): one is string => typeof one === "string") : [];

const instant = (value: unknown): Instant | undefined =>
  typeof value === "string" && !Number.isNaN(Date.parse(value)) ? instantOf(value) : undefined;

const oneOf =
  <T extends string>(values: readonly T[]) =>
  (value: unknown): T | undefined =>
    values.find((one) => one === value);

const kindOf = oneOf(FEED_KINDS);
const formatOf = oneOf(LEARNING_FORMATS);
const blockKindOf = oneOf(ARTICLE_BLOCK_KINDS);
const pendingOf = oneOf(["none", "queued", "running"] as const);

/** One block per kind, with every field the kind needs; a block of unknown kind is dropped. */
const BLOCKS: Readonly<Record<ArticleBlock["kind"], (raw: Fields) => ArticleBlock>> = {
  paragraph: (raw) => ({ kind: "paragraph", text: text(raw.text) }),
  heading: (raw) => ({ kind: "heading", text: text(raw.text) }),
  points: (raw) => ({ kind: "points", items: texts(raw.items) }),
  quote: (raw) => ({ kind: "quote", text: text(raw.text), by: text(raw.by) }),
  figure: (raw) => ({ kind: "figure", value: text(raw.value), text: text(raw.text) }),
};

const readBlock = (raw: unknown): readonly ArticleBlock[] => {
  if (!isFields(raw)) return [];
  const kind = blockKindOf(raw.kind);
  return kind ? [BLOCKS[kind](raw)] : [];
};

const readTerm = (raw: unknown): readonly FeedTerm[] =>
  isFields(raw) && typeof raw.term === "string" && typeof raw.explanation === "string" && raw.term.trim() !== ""
    ? [{ term: raw.term, explanation: raw.explanation }]
    : [];

const readSource = (raw: unknown): readonly FeedSource[] =>
  isFields(raw) && typeof raw.url === "string" ? [{ title: text(raw.title), url: raw.url }] : [];

const list = <T>(value: unknown, read: (raw: unknown) => readonly T[]): readonly T[] =>
  Array.isArray(value) ? value.flatMap(read) : [];

export const readFeedItem = (raw: unknown): FeedItem | undefined => {
  if (!isFields(raw) || typeof raw.id !== "string" || typeof raw.title !== "string") return undefined;
  const kind = kindOf(raw.kind);
  const addedAt = instant(raw.addedAt);
  if (!kind || !addedAt) return undefined;
  const publishedAt = instant(raw.publishedAt);
  const format = formatOf(raw.format);
  const imageUrl = text(raw.imageUrl);
  const note = text(raw.note).trim();
  const terms = list(raw.terms, readTerm);
  return {
    id: raw.id,
    kind,
    topicId: text(raw.topicId),
    topicTitle: text(raw.topicTitle),
    title: raw.title,
    url: text(raw.url),
    sourceTitle: text(raw.sourceTitle),
    gist: text(raw.gist),
    article: list(raw.article, readBlock),
    concepts: texts(raw.concepts),
    buildsOn: texts(raw.buildsOn),
    sources: list(raw.sources, readSource),
    addedAt,
    ...(publishedAt ? { publishedAt } : {}),
    ...(format ? { format } : {}),
    ...(imageUrl ? { imageUrl } : {}),
    ...(note ? { note } : {}),
    ...(terms.length > 0 ? { terms } : {}),
    ...(raw.lead === true ? { lead: true as const } : {}),
  };
};

/** A status the server did not send is read as "nothing ordered, due now", never as a crash. */
export const readFeedStatus = (raw: unknown, now: () => Instant): FeedStatus => {
  const fields = isFields(raw) ? raw : {};
  const lastRunAt = instant(fields.lastRunAt);
  const edition = Number.isInteger(fields.edition) && Number(fields.edition) > 0 ? Number(fields.edition) : undefined;
  return {
    ...(edition ? { edition } : {}),
    nextRunAt: instant(fields.nextRunAt) ?? now(),
    pending: pendingOf(fields.pending) ?? "none",
    ...(lastRunAt ? { lastRunAt } : {}),
  };
};

/** User-facing copy: the UI speaks Russian by design. */
const UNREADABLE = authError("server", "Сервер вернул непонятный ответ");

const queryString = (query: FeedQuery): string => {
  const params = new URLSearchParams(
    Object.entries(query).filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[1] !== ""),
  ).toString();
  return params ? `?${params}` : "";
};

const systemNow = (): Instant => instantOf(Date.now());

export const createFeedClient = (transport: Transport, now: () => Instant = systemNow): FeedClient => {
  const statusOf = (payload: { status?: unknown }): FeedStatus => readFeedStatus(payload.status, now);

  return {
    async putProfile(token, profile) {
      const answer = await transport.request<{ status?: unknown }>("/feed/profile", { method: "PUT", token, body: profile });
      return answer.ok ? ok(statusOf(answer.value)) : answer;
    },

    async list(token, query) {
      const answer = await transport.request<{ items?: unknown; status?: unknown }>(`/feed${queryString(query)}`, { token });
      if (!answer.ok) return answer;
      const items = list(answer.value.items, (raw) => {
        const item = readFeedItem(raw);
        return item ? [item] : [];
      });
      return ok({ items, status: statusOf(answer.value) });
    },

    async item(token, id) {
      const answer = await transport.request<{ item?: unknown }>(`/feed/${encodeURIComponent(id)}`, { token });
      if (!answer.ok) return answer;
      const item = readFeedItem(answer.value.item);
      return item ? ok(item) : err(UNREADABLE);
    },

    async refresh(token) {
      const answer = await transport.request<{ status?: unknown }>("/feed/refresh", { method: "POST", token });
      return answer.ok ? ok(statusOf(answer.value)) : answer;
    },
  };
};

/** Article blocks from untrusted JSON; a block of unknown kind is dropped. Shared with the recaps. */
export const readArticleBlocks = (value: unknown): readonly ArticleBlock[] => list(value, readBlock);
