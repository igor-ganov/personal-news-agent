import { readingMinutes, type DigestItem, type FeedItem, type FeedStatus } from "@pna/core";
import { formatCount, formatDate, formatDateTime } from "../format/labels.js";
import type { CardView } from "./news-card.js";

/*
 * The wording of the feed. Russian strings here are the app's UI copy, which is
 * Russian by design; code and comments stay English.
 */

/** A feed item as the reader's digest item, so the article view reads both the same way. */
export const asDigestItem = (item: FeedItem): DigestItem => ({
  title: item.title,
  url: item.url,
  sourceTitle: item.sourceTitle,
  // The digest model keeps "no date" as null (a stored contract); the feed says it with absence.
  publishedAt: item.publishedAt ?? null,
  summary: item.gist,
  relevance: "",
  tags: [],
  article: item.article,
  ...(item.imageUrl ? { imageUrl: item.imageUrl } : {}),
});

/** FD-7: a learning item says it is learning and in which direction; a compilation says who wrote it. */
export const feedKindLabel = (item: FeedItem): string =>
  item.kind === "learning"
    ? ["Учёба", item.topicTitle, item.format === "compilation" ? "Подборка ИИ" : ""].filter(Boolean).join(" · ")
    : "";

const sourcesLabel = (n: number): string => formatCount(n, ["источник", "источника", "источников"]);

/** Topic (news only), source or the number of sources, date, reading time — what is known. */
export const feedKicker = (item: FeedItem): string => {
  const minutes = readingMinutes(asDigestItem(item));
  const origin = item.format === "compilation" ? sourcesLabel(item.sources.length) : item.sourceTitle;
  return [
    item.kind === "news" ? item.topicTitle : "",
    origin,
    formatFeedDate(item.publishedAt ?? ""),
    minutes > 0 ? `${minutes} мин` : "",
  ]
    .filter((part) => part.length > 0)
    .join(" · ");
};

export const feedCardView = (item: FeedItem): CardView => ({
  title: item.title,
  gist: item.gist,
  kicker: feedKicker(item),
  imageUrl: item.imageUrl ?? "",
  sourceTitle: item.sourceTitle || item.topicTitle,
  kind: feedKindLabel(item),
});

const RU_CLOCK = new Intl.DateTimeFormat("ru-RU", { hour: "2-digit", minute: "2-digit" });

const sameDay = (a: Date, b: Date): boolean => a.toDateString() === b.toDateString();

/** "15:00" today, "2 янв., 15:00" on another day. */
export const formatAround = (instant: string, now: Date = new Date()): string => {
  const at = new Date(instant);
  return sameDay(at, now) ? RU_CLOCK.format(at) : formatDateTime(instant);
};

/** When the next run comes: at its time, or within the hour once it is due (the server orders it on the hour). */
const nextLabel = (status: FeedStatus, now: Date): string =>
  new Date(status.nextRunAt).getTime() > now.getTime() ? `около ${formatAround(status.nextRunAt, now)}` : "в течение часа";

/** FD-8: what the schedule of the feed is, in one line. */
export const feedStatusLine = (status: FeedStatus, now: Date = new Date()): string => {
  if (status.pending === "queued") return "Заказано — коворкер заберёт в течение часа";
  if (status.pending === "running") return "Собирается…";
  const next = nextLabel(status, now);
  return status.lastRunAt
    ? `Обновлено ${formatAround(status.lastRunAt, now)} · следующая сборка ${next}`
    : `Первая сборка ${next}`;
};

/** FD-8: why an unfiltered feed is empty; an ordered run is already said by the status line above. */
export const emptyFeedReason = (status: FeedStatus, now: Date = new Date()): string => {
  if (status.lastRunAt)
    return status.pending === "none"
      ? `В последней сборке ничего не нашлось — следующая ${nextLabel(status, now)}`
      : "В последней сборке ничего не нашлось — новая уже заказана";
  return status.pending === "none"
    ? `Лента ещё не собиралась — первая сборка ${nextLabel(status, now)}`
    : "Лента ещё не собиралась — первая сборка уже заказана. Здесь появятся новости и уроки по вашим темам";
};

/** No root topic is in the feed, so the server will never build one. */
export const NO_FEED_TOPICS = "Ни одна тема не показывается в ленте — включите «В ленте» в настройках темы";

const RU_SHORT_DATE = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short" });

/** "1 янв." this year, "28 дек. 2026 г." another year: the year only when it says something. */
export const formatFeedDate = (instant: string, now: Date = new Date()): string => {
  const at = new Date(instant);
  if (!instant || Number.isNaN(at.getTime())) return "";
  return at.getFullYear() === now.getFullYear() ? RU_SHORT_DATE.format(at) : formatDate(instant);
};
