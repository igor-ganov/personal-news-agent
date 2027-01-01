import { byRole, within, type Target } from "@igor-ganov/e2e-toolkit";

/**
 * What the end-to-end tests look for, by the names a person sees. Kept in one
 * place so a renamed button breaks one line, not every spec.
 */
export const LABELS = {
  appName: "Skill Grower",
  settings: "Настройки",
  accountAndSync: "Аккаунт и синхронизация",
  continue: "Продолжить",
  signInWithKey: "Войти по ключу",
  newAccount: "Новый аккаунт",
  createAccount: "Завести аккаунт",
  sync: "Синхронизировать",
  signOut: "Выйти",
  aboutTab: "О теме",
  deleteTopic: "Удалить тему со всем содержимым",
  confirmDelete: "Да, удалить",
  sourcesTab: "Источники",
  skillsTab: "Навыки",
  addSubtopic: "Добавить подтему",
  newProgram: "Новая программа",
  askIdeas: "Подобрать варианты",
  moreIdeas: "Ещё 3",
  subtopicIdeas: "Идеи подтем",
  skillIdeas: "Идеи навыков",
  titleField: "Название",
  briefField: "Что интересно в этой теме",
  focusField: "Что именно интересно",
  advancedLevel: "продвинутый",
  newTopic: "Новая",
  gatherNews: "Собрать новости",
  gathering: "Собираю",
  twoNews: "2 новости",
  openFeed: "Открыть новости",
  gatherFeed: "Собрать ленту",
  feedHeading: "Новости по темам",
  homeHeading: "Лента",
  topicsLink: "Темы",
  refresh: "Обновить",
  allKinds: "Все",
  learningKind: "Учёба",
  newsKind: "Новости",
  filters: "Фильтры",
  topicFilter: "Тема",
  sinceFilter: "С даты",
  resetTopicAndDate: "Сбросить тему и дату",
  feedOrdered: "Заказано — коворкер заберёт в течение часа",
  feedNeverBuilt: "Лента ещё не собиралась — первая сборка",
  feedUpdated: "Обновлено",
  learningBadge: "Учёба · ",
  compilationBadge: "Подборка ИИ",
  compilationSources: "Источники подборки",
  teaches: "Чему учит",
  feedRole: "В ленте",
  onlyLearning: "Только учёба",
  sinceField: "Новости с",
  sinceManual: "Задано вручную",
  goalField: "Чего хотите добиться",
  weeksSlider: "Длительность",
  sessionsSlider: "Занятий в неделю",
  minutesSlider: "Минут за раз",
  setupReady: "Настройки подобраны по названию",
  tuning: "Тонкая настройка",
  paceDetails: "Настроить",
  create: "Создать",
  queued: "Ждёт коворкера — он заходит раз в час",
  back: "Назад",
  mockItem: "Обновление по",
  mockHeading: "Что изменилось",
  mockFigure: "2×",
  openSource: "Открыть первоисточник",
  addOwnSource: "Добавить свой источник",
  sourceUrlField: "Ссылка",
  editTopic: "Редактировать тему",
  cancel: "Отмена",
  myTopics: "Мои темы",
  newTopicHeading: "Новая тема",
  recapsLink: "Итоги года",
  recapQueued: "В очереди",
  recapTimeline: "Год по месяцам",
  recapSources: "Источники",
  recapKind: "Итоги года · ",
} as const;

/** The six topics the fresh-start migration prepares, as the list shows them. */
export const SEEDED_TOPICS = [
  "AI-агенты и LLM",
  "Облако и DevOps",
  "Безопасность и вход",
  "Frontend-платформа",
  "Архитектура и ФП",
  "Продвижение проектов",
] as const;

/** What the mock generator writes, as the specs read it back. */
export const MOCK = {
  subtopicIdea: (n: number, parent: string): string => `Подтема ${n}: ${parent}`,
  ownSubtopic: "Подтема 3 — мой вариант",
  skillIdea: (n: number, parent: string): string => `Навык ${n}: ${parent}`,
  focusDigest: "Фокус 3.1 — дайджест",
  releasesFocus: (title: string): string => `${title}: релизы`,
  sixWeeks: "6 недель",
} as const;

/** A topic in the list, by the title its button starts with. */
export const topicButton = (title: string): Target => byRole("button", { name: new RegExp(`^${title}`) });

/** An idea in a named list of ideas, by the title its button starts with. */
export const ideaButton = (list: string, title: string): Target =>
  within(byRole("list", { name: list }), byRole("button", { name: new RegExp(`^${title}`) }));

/** The year recaps as the section names them, and what the spec's coworker writes (e2e/support/recaps.ts). */
export const RECAPS_TEXT = {
  heading: /^Итоги \d{4} года$/,
  ready: (n: number, of: number): string => `Готово ${n} из ${of}`,
  title: (topic: string): string => `Итоги: ${topic}`,
  anyTitle: /^Итоги: /,
} as const;

/** What the spec's coworker writes into the feed (e2e/support/coworker.ts), as the cards are named. */
export const FEED_NEWS_CARDS: Target = byRole("link", { name: /^Новость: / });
export const FEED_LEARNING_CARDS: Target = byRole("link", { name: /^(Урок|Подборка): / });
export const FEED_COMPILATION: Target = byRole("link", { name: /^Подборка: / });

/** A news card: a link named after the mock generator's item. */
export const NEWS_CARDS: Target = byRole("link", { name: new RegExp(LABELS.mockItem) });

/** The morning edition as the reader sees it (specs/morning-edition). */
export const EDITION = {
  masthead: /^(Утренний|Вечерний) выпуск$/,
  number: (n: number): string => `№ ${n}`,
  count: (n: number): string => `${n} материалов`,
  progressLabel: "Прочитано в выпуске",
  progress: (read: number, total: number): RegExp => new RegExp(`^Прочитано ${read} из ${total} · осталось около \\d+ мин$`),
  /** The visible progress line of the header. */
  progressText: /^Прочитано \d+ из \d+/,
  allRead: "Выпуск прочитан",
  leadRegion: "Главное",
  leadChip: "Главное",
  techSection: "Инженерия и ИИ",
  lesson: "Урок выпуска",
  lessonStep: /шаг\s1/,
  brief: "Коротко об остальном",
  briefChip: "Коротко",
  end: "На этом выпуск всё",
  sectionsNav: "Разделы выпуска",
  understood: "Понятно",
  nextInEdition: "Дальше в выпуске",
  nextOf: (k: number, total: number): RegExp => new RegExp(`^Дальше в выпуске · ${k} из ${total}`),
  toEnd: "К концу выпуска",
  anyNews: /^Новость: /,
} as const;

/** The home's title: «Лента» while empty or filtered, the edition's masthead once the coworker brought one. */
export const HOME_HEADING: Target = byRole("heading", { level: 1, name: /^(Лента|Утренний выпуск|Вечерний выпуск)$/ });
