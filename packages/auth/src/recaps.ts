import {
  err,
  instantOf,
  ok,
  RECAP_ANGLES,
  RECAP_STATUSES,
  type Instant,
  type Recap,
  type RecapEntry,
  type RecapList,
  type RecapMonth,
  type RecapSource,
  type Result,
} from "@pna/core";
import { authError, type AuthError } from "./errors.js";
import { readArticleBlocks } from "./feed.js";
import type { Transport } from "./transport.js";

/**
 * The year recaps the server writes for the account (RC-8). Everything it
 * answers is untrusted JSON, read once here into the domain's types; anything
 * malformed is dropped rather than passed on half-typed.
 */
export interface RecapClient {
  list(token: string): Promise<Result<RecapList, AuthError>>;
  item(token: string, id: string): Promise<Result<Recap, AuthError>>;
  refresh(token: string): Promise<Result<RecapList, AuthError>>;
}

type Fields = Readonly<Record<string, unknown>>;

const isFields = (value: unknown): value is Fields => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const text = (value: unknown): string => (typeof value === "string" ? value : "");
const instant = (value: unknown): Instant | undefined =>
  typeof value === "string" && !Number.isNaN(Date.parse(value)) ? instantOf(value) : undefined;
const year = (value: unknown): number | undefined => (Number.isInteger(value) ? Number(value) : undefined);
const oneOf =
  <T extends string>(values: readonly T[]) =>
  (value: unknown): T | undefined =>
    values.find((one) => one === value);
const statusOf = oneOf(RECAP_STATUSES);
const angleOf = oneOf(RECAP_ANGLES);

const many = <T>(value: unknown, read: (raw: unknown) => T | undefined): readonly T[] =>
  Array.isArray(value) ? value.flatMap((raw) => read(raw) ?? []) : [];

const readMonth = (raw: unknown): RecapMonth | undefined =>
  isFields(raw) && Number.isInteger(raw.month) && typeof raw.text === "string" ? { month: Number(raw.month), text: raw.text } : undefined;

const readSource = (raw: unknown): RecapSource | undefined => {
  if (!isFields(raw) || typeof raw.url !== "string" || typeof raw.title !== "string") return undefined;
  const publishedAt = instant(raw.publishedAt);
  return { title: raw.title, url: raw.url, ...(publishedAt ? { publishedAt } : {}) };
};

export const readRecapEntry = (raw: unknown): RecapEntry | undefined => {
  if (!isFields(raw) || typeof raw.topicId !== "string") return undefined;
  const status = statusOf(raw.status);
  const at = year(raw.year);
  if (!status || at === undefined) return undefined;
  const writtenAt = instant(raw.writtenAt);
  const id = text(raw.id);
  return {
    topicId: raw.topicId,
    topicTitle: text(raw.topicTitle),
    year: at,
    status,
    ...(id ? { id, title: text(raw.title), gist: text(raw.gist) } : {}),
    ...(writtenAt ? { writtenAt } : {}),
  };
};

export const readRecap = (raw: unknown): Recap | undefined => {
  if (!isFields(raw) || typeof raw.id !== "string" || typeof raw.title !== "string") return undefined;
  const at = year(raw.year);
  const writtenAt = instant(raw.writtenAt);
  if (at === undefined || !writtenAt) return undefined;
  return {
    id: raw.id,
    topicId: text(raw.topicId),
    topicTitle: text(raw.topicTitle),
    angle: angleOf(raw.angle) ?? "news",
    year: at,
    title: raw.title,
    gist: text(raw.gist),
    article: readArticleBlocks(raw.article),
    timeline: many(raw.timeline, readMonth),
    sources: many(raw.sources, readSource),
    writtenAt,
  };
};

/** User-facing copy: the UI speaks Russian by design. */
const UNREADABLE = authError("server", "Сервер вернул непонятный ответ");

const readList = (raw: { year?: unknown; recaps?: unknown }): Result<RecapList, AuthError> => {
  const at = year(raw.year);
  return at === undefined ? err(UNREADABLE) : ok({ year: at, recaps: many(raw.recaps, readRecapEntry) });
};

export const createRecapClient = (transport: Transport): RecapClient => ({
  async list(token) {
    const answer = await transport.request<{ year?: unknown; recaps?: unknown }>("/recaps", { token });
    return answer.ok ? readList(answer.value) : answer;
  },

  async item(token, id) {
    const answer = await transport.request<{ recap?: unknown }>(`/recaps/${encodeURIComponent(id)}`, { token });
    if (!answer.ok) return answer;
    const recap = readRecap(answer.value.recap);
    return recap ? ok(recap) : err(UNREADABLE);
  },

  async refresh(token) {
    const answer = await transport.request<{ year?: unknown; recaps?: unknown }>("/recaps/refresh", { method: "POST", token });
    return answer.ok ? readList(answer.value) : answer;
  },
});
