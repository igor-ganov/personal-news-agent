import { parseModelInstant, RECAP_MIN_BLOCKS, RECAP_MIN_SOURCES, toArticleBlocks, type RecapJobInput, type RecapResultPayload } from "@pna/agent";
import { storyKey } from "@pna/core";

type Source = RecapResultPayload["sources"][number];

const isHttps = (url: string): boolean => {
  try {
    return new URL(url.trim()).protocol === "https:";
  } catch {
    return false;
  }
};

/** A source counts when it was published in the year, or reviews it by the end of March after. */
const sourceWindow = (year: number): { readonly from: number; readonly to: number } => ({
  from: Date.UTC(year, 0, 1),
  to: Date.UTC(year + 1, 3, 1),
});

const identityProblems = (input: RecapJobInput, result: RecapResultPayload): string[] => [
  ...(result.topic_id === input.topic.id ? [] : [`topic_id "${result.topic_id}" is not this job's topic "${input.topic.id}"`]),
  ...(result.year === input.year ? [] : [`year ${result.year} is not this job's year ${input.year}`]),
  ...(result.title.trim() && result.gist.trim() ? [] : ["title and gist are required"]),
];

const articleProblems = (result: RecapResultPayload): string[] => {
  const blocks = toArticleBlocks(result.article).length;
  return blocks < RECAP_MIN_BLOCKS ? [`the article needs at least ${RECAP_MIN_BLOCKS} blocks (has ${blocks})`] : [];
};

const dateProblem = (year: number) => {
  const window = sourceWindow(year);
  return (source: Source): string[] => {
    const published = parseModelInstant(source.published_at);
    if (!published) return [`${source.url}: no date — give the date the page states`];
    const at = Date.parse(published);
    return at < window.from || at >= window.to
      ? [`${source.url}: published ${source.published_at}, outside ${year} — bring a page from the year or a review of it`]
      : [];
  };
};

const sourceProblems = (input: RecapJobInput, result: RecapResultPayload): string[] => {
  const https = result.sources.filter((source) => isHttps(source.url));
  const keys = https.map((source) => storyKey(source.url));
  const distinct = new Set(keys).size;
  const repeats = [...new Set(keys.filter((key, i) => keys.indexOf(key) !== i))];
  return [
    ...(distinct < RECAP_MIN_SOURCES ? [`a recap needs at least ${RECAP_MIN_SOURCES} distinct https sources (has ${distinct})`] : []),
    ...result.sources.filter((source) => !isHttps(source.url)).map((source) => `${source.url}: every source must be https`),
    ...repeats.map((key) => `${key}: appears more than once in sources`),
    ...https.filter((source, i) => keys.indexOf(storyKey(source.url)) === i).flatMap(dateProblem(input.year)),
  ];
};

const timelineProblems = (result: RecapResultPayload): string[] =>
  result.timeline.flatMap((entry) => [
    ...(entry.month >= 1 && entry.month <= 12 ? [] : [`timeline month ${entry.month}: months are 1-12`]),
    ...(entry.text.trim() ? [] : [`timeline month ${entry.month}: empty text`]),
  ]);

/** RC-6: every reason a recap is refused, all at once, so one resubmission can fix them all. */
export const checkRecap = (input: RecapJobInput, result: RecapResultPayload): string[] => [
  ...identityProblems(input, result),
  ...articleProblems(result),
  ...sourceProblems(input, result),
  ...timelineProblems(result),
];
