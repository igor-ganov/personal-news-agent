import { parseModelInstant, toArticleBlocks, type FeedJobInput, type FeedResultPayload } from "@pna/agent";
import { addMs, isBefore, markableText, storyKey, termsIn } from "@pna/core";

/** News dated a little before the window still counts: sources round their timestamps. */
const WINDOW_SLACK_MS = 12 * 3_600_000;
const MIN_NEWS_BLOCKS = 3;
const MIN_COMPILATION_BLOCKS = 6;
const MIN_COMPILATION_SOURCES = 2;
const MAX_CONCEPTS = 6;

type News = FeedResultPayload["news"][number];
type Learning = FeedResultPayload["learning"][number];

const isHttps = (url: string): boolean => {
  try {
    return new URL(url.trim()).protocol === "https:";
  } catch {
    return false;
  }
};

const countBy = <T>(items: readonly T[], key: (item: T) => string): ReadonlyMap<string, number> =>
  items.reduce((counts, item) => counts.set(key(item), (counts.get(key(item)) ?? 0) + 1), new Map<string, number>());

const quotaProblems = (input: FeedJobInput, result: FeedResultPayload): string[] => {
  const quotas = new Map(input.news.map((entry) => [entry.topic.id, entry.quota]));
  const counts = countBy(result.news, (item) => item.topic_id);
  const gaps = new Set(result.gaps.map((gap) => gap.topic_id));
  return [
    ...[...counts].flatMap(([topicId, count]) => {
      const quota = quotas.get(topicId);
      if (quota === undefined) return [`news topic_id "${topicId}" is not in NEWS QUOTAS`];
      return count > quota ? [`${topicId}: ${count} stories, quota ${quota} — keep the best ${quota}`] : [];
    }),
    ...input.news
      .filter((entry) => !counts.has(entry.topic.id) && !gaps.has(entry.topic.id))
      .map((entry) => `${entry.topic.id}: no stories and no gap — find stories for it, or report a gap with the reason`),
  ];
};

const urlProblems = (input: FeedJobInput, result: FeedResultPayload): string[] => {
  const seen = new Set(input.seenUrls);
  const urls = [...result.news.map((item) => item.url), ...result.learning.map((item) => item.url)].filter(
    (url) => url.trim().length > 0,
  );
  const repeats = [...countBy(urls, storyKey)].filter(([, count]) => count > 1).map(([key]) => key);
  return [
    ...urls.filter((url) => !isHttps(url)).map((url) => `${url}: every url must be https`),
    ...urls.filter((url) => seen.has(storyKey(url))).map((url) => `${url}: already shown to the owner — bring another page`),
    ...repeats.map((key) => `${key}: appears more than once in this result`),
  ];
};

const newsProblems = (input: FeedJobInput) => (item: News): string[] => {
  const published = parseModelInstant(item.published_at);
  const earliest = addMs(input.window.from, -WINDOW_SLACK_MS);
  return [
    ...(published ? [] : [`${item.url}: no published_at — give the date the page states`]),
    ...(published && isBefore(published, earliest) ? [`${item.url}: published ${item.published_at}, older than the window`] : []),
    ...(item.article.length < MIN_NEWS_BLOCKS ? [`${item.url}: a news article needs at least ${MIN_NEWS_BLOCKS} blocks`] : []),
    ...(item.title.trim() && item.gist.trim() ? [] : [`${item.url}: title and gist are required`]),
  ];
};

const learningProblems = (input: FeedJobInput) => {
  const tracks = new Map(input.learning.map((track) => [track.topic.id, new Set(track.covered.map((c) => c.toLowerCase()))]));
  return (item: Learning): string[] => {
    const covered = tracks.get(item.track_id);
    const label = item.url || item.title;
    const concepts = item.concepts.map((concept) => concept.trim()).filter((concept) => concept.length > 0);
    return [
      ...(covered ? [] : [`learning track_id "${item.track_id}" is not in LEARNING TRACKS of this run`]),
      ...(item.format === "article" && !item.url.trim() ? [`${label}: an "article" item needs its url`] : []),
      ...(item.format === "compilation" && item.article.length < MIN_COMPILATION_BLOCKS
        ? [`${label}: a compilation needs at least ${MIN_COMPILATION_BLOCKS} blocks`]
        : []),
      ...(item.format === "compilation" && item.sources.filter((source) => isHttps(source.url)).length < MIN_COMPILATION_SOURCES
        ? [`${label}: a compilation needs at least ${MIN_COMPILATION_SOURCES} sources with https urls`]
        : []),
      ...(item.format === "article" && item.article.length < MIN_NEWS_BLOCKS ? [`${label}: an article needs at least ${MIN_NEWS_BLOCKS} blocks`] : []),
      ...(concepts.length === 0 || concepts.length > MAX_CONCEPTS ? [`${label}: give 1-${MAX_CONCEPTS} concepts`] : []),
      ...(covered && concepts.length > 0 && concepts.every((concept) => covered.has(concept.toLowerCase()))
        ? [`${label}: teaches nothing new — every concept is already covered; go one step further`]
        : []),
    ];
  };
};

const MAX_NOTE = 140;
const MAX_TERMS = 3;
const MAX_EXPLANATION = 300;

type Margins = Pick<News, "note" | "terms" | "gist" | "article" | "url" | "title">;

const noteProblems = (label: string, note: string): string[] => [
  ...(note.length > MAX_NOTE ? [`${label}: note is ${note.length} characters, at most ${MAX_NOTE}`] : []),
  ...(/[\r\n]/.test(note) ? [`${label}: note must be one line`] : []),
];

const termProblems = (label: string, item: Margins): string[] => {
  const text = markableText({ gist: item.gist, article: toArticleBlocks(item.article) });
  const names = item.terms.map((one) => one.term.trim().toLowerCase());
  return [
    ...(item.terms.length > MAX_TERMS ? [`${label}: at most ${MAX_TERMS} terms, got ${item.terms.length}`] : []),
    ...item.terms.flatMap((one) => [
      ...(one.term.trim() ? [] : [`${label}: a term is empty`]),
      ...(one.term.trim() && termsIn(text, [one]).length === 0 ? [`${label}: term "${one.term}" does not occur in the gist or a paragraph as whole words — copy it verbatim`] : []),
      ...(one.explanation.trim() ? [] : [`${label}: term "${one.term}" needs an explanation`]),
      ...(one.explanation.length > MAX_EXPLANATION ? [`${label}: explanation of "${one.term}" is ${one.explanation.length} characters, at most ${MAX_EXPLANATION}`] : []),
    ]),
    ...[...new Set(names.filter((name, i) => name && names.indexOf(name) !== i))].map((name) => `${label}: term "${name}" appears twice`),
  ];
};

/** NT-2: a note is one short line; terms are few, explained and really in the text. */
const marginProblems = (item: Margins): string[] => {
  const label = item.url || item.title;
  return [...noteProblems(label, item.note), ...termProblems(label, item)];
};

/** NT-2: the lead is one of this result's news items; no news, no lead. */
const leadProblems = (result: FeedResultPayload): string[] => {
  const urls = result.news.map((item) => item.url.trim());
  const lead = result.lead.trim();
  return urls.length === 0 && lead === ""
    ? []
    : urls.includes(lead) && lead !== ""
      ? []
      : [`lead must be the url of a news item of this result (got "${result.lead}")${urls.length === 0 ? " — with no news leave it empty" : ""}`];
};

/** FD-4: every reason a feed result is refused, all at once, so one resubmission can fix them all. */
export const checkFeed = (input: FeedJobInput, result: FeedResultPayload): string[] => [
  ...quotaProblems(input, result),
  ...urlProblems(input, result),
  ...result.news.flatMap(newsProblems(input)),
  ...result.learning.flatMap(learningProblems(input)),
  ...[...result.news, ...result.learning].flatMap(marginProblems),
  ...leadProblems(result),
];
