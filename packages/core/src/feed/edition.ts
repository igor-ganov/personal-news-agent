import { articleMinutes } from "../digests/article.js";
import type { Instant } from "../time/instant.js";
import type { FeedItem, FeedTerm } from "./item.js";

/*
 * ED: the feed read as a finite edition. Pure: the newest run of a page of
 * items, grouped the way a paper is. Section titles are UI copy (Russian by
 * design); the stems match Russian and English topic titles.
 */

export interface SectionRef {
  readonly key: string;
  readonly title: string;
}

interface SectionRule {
  readonly key: string;
  readonly title: string;
  readonly match: RegExp;
  /** A region is named by its topics while they are few («Италия и Генуя»). */
  readonly region?: true;
}

/** ED-3: the paper's sections in the order they print; the first rule that matches a topic's title wins. */
const SECTION_RULES: readonly SectionRule[] = [
  { key: "world", title: "Мир и война", match: /войн|war\b|кризис|crisis|конфликт|conflict|политик|politic|геополит|дипломат|diplomac|международн|international/ },
  { key: "economy", title: "Экономика и труд", match: /эконом|econom|труд|labou?r|рабоч|worker|профсоюз|union|забастов|strike|финанс|financ|рынок|market|бизнес|business/ },
  { key: "russia", title: "Россия", match: /росси|russia/, region: true },
  { key: "italy", title: "Италия", match: /итал|ital|генуя|генуи|genoa|genova|лигури|liguria/, region: true },
  { key: "tech", title: "Инженерия и ИИ", match: /инженер|engineer|разработ|develop|программ|software|\bии\b|\bai\b|ai-|llm|нейросет|кибер|cyber|безопасн|security|devops|облак|cloud|frontend|архитект|architect/ },
];

const RULE_ORDER = new Map(SECTION_RULES.map((rule, i) => [rule.key, i]));
const MAX_REGION_NAMES = 2;

const ruleOf = (title: string): SectionRule | undefined => SECTION_RULES.find((rule) => rule.match.test(title.toLowerCase()));

/** ED-3: the section a root topic prints in; a topic no rule knows gets a section of its own. */
export const sectionOf = (topicId: string, topicTitle: string): SectionRef => {
  const rule = ruleOf(topicTitle);
  return rule ? { key: rule.key, title: rule.title } : { key: `topic:${topicId}`, title: topicTitle };
};

export interface EditionSection extends SectionRef {
  /** One full story per topic, in the order the topics first appear. */
  readonly stories: readonly FeedItem[];
}

export interface EditionLesson {
  readonly item: FeedItem;
  /** How many items of this track the page holds up to and including this one. */
  readonly step: number;
}

export interface Edition {
  /** When the run finished: every item of the edition carries it. */
  readonly addedAt: Instant;
  readonly lead?: FeedItem;
  readonly sections: readonly EditionSection[];
  readonly lesson?: EditionLesson;
  /** How many sections print before the lesson. */
  readonly lessonAfter: number;
  /** «Коротко об остальном»: every item that is not the lead, a story or the lesson. */
  readonly brief: readonly FeedItem[];
  /** ED-12: the reading order — lead, sections with the lesson in place, brief. */
  readonly order: readonly FeedItem[];
  /** ED-7: the previous run's unread items. */
  readonly yesterday: readonly FeedItem[];
}

/** Distinct run instants, newest first as the server serves them. */
const runInstants = (items: readonly FeedItem[]): readonly Instant[] => [...new Set(items.map((item) => item.addedAt))];

/** One story per topic: its first news item, or its first item when it has no news. */
const firstPerTopic = (items: readonly FeedItem[]): readonly FeedItem[] => {
  const pick = (topicId: string): FeedItem | undefined =>
    items.find((other) => other.topicId === topicId && other.kind === "news") ?? items.find((other) => other.topicId === topicId);
  return items.filter((item) => pick(item.topicId) === item);
};

const regionTitle = (rule: SectionRule, stories: readonly FeedItem[]): string => {
  const names = [...new Set(stories.map((story) => story.topicTitle))];
  return names.length <= MAX_REGION_NAMES ? names.join(" и ") : rule.title;
};

const sectionTitle = (ref: SectionRef, stories: readonly FeedItem[]): string => {
  const rule = SECTION_RULES.find((one) => one.key === ref.key);
  return rule?.region ? regionTitle(rule, stories) : ref.title;
};

const rankOf = (key: string, firstSeen: number): number => RULE_ORDER.get(key) ?? SECTION_RULES.length + firstSeen;

/** Groups stories by section: rule sections in print order, then topic sections as they first appear. */
const groupSections = (stories: readonly FeedItem[]): readonly EditionSection[] => {
  const groups = stories.reduce((map, story) => {
    const ref = sectionOf(story.topicId, story.topicTitle);
    return map.set(ref.key, { ref, stories: [...(map.get(ref.key)?.stories ?? []), story] });
  }, new Map<string, { ref: SectionRef; stories: readonly FeedItem[] }>());
  return [...groups.values()]
    .map((group, i) => ({ group, rank: rankOf(group.ref.key, i) }))
    .sort((a, b) => a.rank - b.rank)
    .map(({ group }) => ({ key: group.ref.key, title: sectionTitle(group.ref, group.stories), stories: group.stories }));
};

const stepOf = (lesson: FeedItem, page: readonly FeedItem[]): number =>
  page.filter((item) => item.kind === "learning" && item.topicId === lesson.topicId && item.addedAt <= lesson.addedAt).length;

const leadOf = (run: readonly FeedItem[]): FeedItem | undefined => {
  const news = run.filter((item) => item.kind === "news");
  return news.find((item) => item.lead === true) ?? groupSections(firstPerTopic(news))[0]?.stories[0];
};

const readingOrder = (
  lead: FeedItem | undefined,
  sections: readonly EditionSection[],
  lesson: FeedItem | undefined,
  lessonAfter: number,
  brief: readonly FeedItem[],
): readonly FeedItem[] => [
  ...(lead ? [lead] : []),
  ...sections.slice(0, lessonAfter).flatMap((section) => section.stories),
  ...(lesson ? [lesson] : []),
  ...sections.slice(lessonAfter).flatMap((section) => section.stories),
  ...brief,
];

/** ED-1…ED-7, ED-12: the newest run of `page` laid out as an edition; nothing for an empty page. */
export const buildEdition = (page: readonly FeedItem[], readIds: ReadonlySet<string>): Edition | undefined => {
  const [newest, previous] = runInstants(page);
  if (newest === undefined) return undefined;
  const run = page.filter((item) => item.addedAt === newest);
  const lead = leadOf(run);
  const lesson = run.find((item) => item.kind === "learning");
  const rest = run.filter((item) => item !== lead && item !== lesson);
  // The lead is its topic's story: that topic's other items go to the brief.
  const stories = firstPerTopic(rest).filter((item) => item.topicId !== lead?.topicId || item.kind !== lead.kind);
  const brief = rest.filter((item) => !stories.includes(item));
  const sections = groupSections(stories);
  const lessonAfter = Math.ceil(sections.length / 2);
  return {
    addedAt: newest,
    ...(lead ? { lead } : {}),
    sections,
    ...(lesson ? { lesson: { item: lesson, step: stepOf(lesson, page) } } : {}),
    lessonAfter,
    brief,
    order: readingOrder(lead, sections, lesson, lessonAfter, brief),
    yesterday: previous === undefined ? [] : page.filter((item) => item.addedAt === previous && !readIds.has(item.id)),
  };
};

export interface EditionProgress {
  readonly read: number;
  readonly total: number;
  /** Minutes the unread items take; at least 1 while any is unread. */
  readonly minutesLeft: number;
  readonly done: boolean;
}

/** ED-8: how far the reader is through the edition. */
export const editionProgress = (order: readonly FeedItem[], readIds: ReadonlySet<string>): EditionProgress => {
  const unread = order.filter((item) => !readIds.has(item.id));
  const minutes = unread.reduce((sum, item) => sum + articleMinutes(item.article), 0);
  return {
    read: order.length - unread.length,
    total: order.length,
    minutesLeft: unread.length > 0 ? Math.max(1, minutes) : 0,
    done: unread.length === 0,
  };
};

const EVENING_FROM = 15;
const MORNING_FROM = 3;

/** ED-1: a run finished in the afternoon or at night is the evening edition. */
export const editionTitle = (localHour: number): string =>
  localHour >= EVENING_FROM || localHour < MORNING_FROM ? "Вечерний выпуск" : "Утренний выпуск";

/** ED-9: the device's read log keeps this many ids, the newest. */
export const READ_LOG_LIMIT = 2_000;

/** ED-9: `id` read now: once in the log, newest last, the oldest dropped past the limit. */
export const markRead = (log: readonly string[], id: string): readonly string[] =>
  [...log.filter((one) => one !== id), id].slice(-READ_LOG_LIMIT);

const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * NT-2, NT-5: a term as a pattern: its words in any case, any run of spaces between them, and whole — a letter or
 * digit right before or after it means another word («ИИ» is not found in «линии»).
 */
export const termPattern = (term: string): RegExp =>
  new RegExp(`(?<![\\p{L}\\p{N}])${term.trim().split(/\s+/).map(escape).join("\\s+")}(?![\\p{L}\\p{N}])`, "iu");

/** NT-2, NT-5: the terms whose words occur in `text`, case and spacing aside. */
export const termsIn = (text: string, terms: readonly FeedTerm[]): readonly FeedTerm[] =>
  terms.filter((term) => term.term.trim().length > 0 && termPattern(term.term).test(text));

/** NT-5: the text the app marks terms in — the gist and the paragraphs; lists, quotes, figures and headings stay plain. */
export const markableText = (item: Pick<FeedItem, "gist" | "article">): string =>
  [item.gist, ...item.article.flatMap((block) => (block.kind === "paragraph" ? [block.text] : []))].join("\n");
