import {
  ok,
  STARTED_PROGRESS,
  type ArticleBlock,
  type DigestDraft,
  type ProgramDraft,
  type QuizDraft,
  type SourceCandidate,
  type Setup,
  type SetupKind,
  type Suggestion,
  type SuggestionKind,
} from "@pna/core";
import type {
  BuildDigestInput,
  BuildQuizInput,
  ContentProvider,
  DiscoverSourcesInput,
  DraftProgramInput,
  GenerationOptions,
  SetupInput,
  SuggestInput,
  WriteLessonInput,
} from "../ports/content-provider.js";

/** The mock's ideas are numbered, so «ещё» visibly brings new ones. */
const IDEA_POOL = 60;

const IDEA_NOUN: Readonly<Record<SuggestionKind, string>> = { subtopic: "Подтема", skill: "Навык" };

const ideaOf = (kind: SuggestionKind, topic: string, n: number): Suggestion => ({
  title: `${IDEA_NOUN[kind]} ${n}: ${topic}`,
  summary: `Заглушка идеи ${n} для темы «${topic}»`,
  brief: kind === "skill" ? `Научиться применять идею ${n} на практике` : `Следить за направлением ${n} внутри темы «${topic}»`,
  focus: kind === "skill" ? [] : [`Фокус ${n}.1`, `Фокус ${n}.2`],
});

/** The mock's settings name the typed title, so a test sees them follow the name. */
const SETUP_OF: { readonly [K in SetupKind]: (title: string) => Setup } = {
  topic: (title) => ({
    kind: "topic",
    brief: `Хочу следить за «${title}»: что выходит нового и что из этого применимо на практике.`,
    level: "advanced",
    focus: [`${title}: релизы`, `${title}: практика`, `${title}: подводные камни`],
    excludes: ["Реклама и пресс-релизы"],
  }),
  skill: (title) => ({
    kind: "skill",
    weeks: 6,
    sessionsPerWeek: 2,
    minutesPerSession: 60,
    note: `6 недель по 2 занятия — хватит, чтобы освоить «${title}» на практике.`,
  }),
};

const hash = (value: string): string => {
  let h = 0;
  for (const char of value) h = (h * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  return h.toString(36);
};

/** A drawn poster inlined as data, so the offline feed has a picture without the network. */
export const MOCK_POSTER = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90"><rect width="160" height="90" fill="#e8e1d3"/><path d="M10 75 L55 35 L85 60 L110 40 L150 75" fill="none" stroke="#2b2722" stroke-width="3"/><circle cx="120" cy="22" r="9" fill="none" stroke="#2b2722" stroke-width="3"/></svg>',
)}`;

/** Every kind of article block once, so the reader is exercised whole. */
const mockArticle = (focus: string): readonly ArticleBlock[] => [
  { kind: "paragraph", text: `Демонстрационная статья по фокусу «${focus}», собранная без обращения к сети.` },
  { kind: "figure", value: "2×", text: "быстрее, чем в прошлой версии" },
  { kind: "heading", text: "Что изменилось" },
  { kind: "points", items: ["Первое изменение", "Второе изменение", "Третье изменение"] },
  { kind: "quote", text: "Это заглушка, но читается как настоящая новость.", by: "Мок-провайдер" },
  { kind: "heading", text: "Что это значит для вас" },
  { kind: "paragraph", text: "Можно проверить, как выглядит статья, не тратя деньги на модель." },
];

/** ASCII-only, so the generated URLs stay comparable without punycode surprises. */
const slug = (value: string): string => {
  const ascii = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return ascii || `t${hash(value)}`;
};

/**
 * A deterministic provider: same input, same output, no network.
 *
 * It backs offline development and the app's own tests, and it is what the
 * settings screen falls back to when no API key is configured — so every
 * screen stays usable before the user has set anything up.
 */
export const createMockProvider = (): ContentProvider => ({
  id: "mock",

  async discoverSources(input: DiscoverSourcesInput, options?: GenerationOptions) {
    const base = slug(input.context.topic.title);
    const known = new Set(input.known.map((s) => s.key));
    const blocked = new Set(input.blockedHosts);

    const candidates: SourceCandidate[] = input.context.focusAreas
      .slice(0, input.limit)
      .map((focus, i) => ({
        title: `${focus.title} — дайджест`,
        url: `https://${base}-${i + 1}.example/feed`,
        kind: i % 2 === 0 ? ("rss" as const) : ("blog" as const),
        rationale: `Покрывает фокус «${focus.title}»`,
      }));

    const fallback: SourceCandidate = {
      title: `${input.context.topic.title} weekly`,
      url: `https://${base}.example/weekly`,
      kind: "newsletter",
      rationale: "Обзорная рассылка по теме",
    };

    // Played back as a real run reports it, so the app's progress path runs offline too.
    candidates.forEach((candidate, i) =>
      options?.onProgress?.({ ...STARTED_PROGRESS, stage: "writing", item: candidate.title, items: i + 1 }),
    );

    return ok(
      [...candidates, fallback]
        .filter((c) => !blocked.has(new URL(c.url).hostname))
        .filter((c) => !known.has(`${new URL(c.url).hostname}${new URL(c.url).pathname}`))
        .slice(0, input.limit),
    );
  },

  async buildDigest(input: BuildDigestInput) {
    const draft: DigestDraft = {
      headline: `${input.context.topic.title}: что нового`,
      summary: `Заглушка дайджеста за период ${input.window.from} — ${input.window.to}.`,
      sections: input.context.focusAreas.slice(0, 2).map((focus, i) => ({
        title: focus.title,
        items: [
          {
            title: `Обновление по «${focus.title}»`,
            url: `https://example.invalid/${slug(focus.title)}-${i}`,
            sourceTitle: input.sources[0]?.title ?? "example",
            publishedAt: input.window.from,
            summary: "Демонстрационный элемент дайджеста без обращения к сети.",
            relevance: `Соответствует фокусу «${focus.title}»`,
            tags: ["mock"],
            // Only the first item has a poster, so the placeholder path runs offline too.
            ...(i === 0 ? { imageUrl: MOCK_POSTER } : {}),
            article: mockArticle(focus.title),
          },
        ],
      })),
      sourceIds: [],
    };
    return ok(draft);
  },

  async draftProgram(input: DraftProgramInput) {
    const sessions = Math.max(1, input.weeks * input.sessionsPerWeek);
    const moduleCount = Math.min(3, sessions);
    const perModule = Math.ceil(sessions / moduleCount);

    const draft: ProgramDraft = {
      title: `${input.context.topic.title}: программа`,
      goal: input.intent.trim() || `Разобраться в теме «${input.context.topic.title}»`,
      rationale: `Заглушка плана на ${input.weeks} нед. в режиме «${input.continuation}».`,
      modules: Array.from({ length: moduleCount }, (_, m) => ({
        title: `Модуль ${m + 1}`,
        objective: `Освоить блок ${m + 1}`,
        lessons: Array.from(
          { length: Math.min(perModule, sessions - m * perModule) },
          (_, l) => ({
            title: `Занятие ${m * perModule + l + 1}`,
            objective: `Цель занятия ${m * perModule + l + 1}`,
            estimatedMinutes: input.minutesPerSession,
          }),
        ),
      })).filter((module) => module.lessons.length > 0),
    };
    return ok(draft);
  },

  async writeLesson(input: WriteLessonInput) {
    return ok({
      keyPoints: [`Ключевая мысль по теме «${input.lesson.title}»`],
      body: [
        `# ${input.lesson.title}`,
        "",
        `Цель: ${input.lesson.objective}`,
        "",
        "Это офлайн-заглушка лекции. Подключите ключ API, чтобы получать настоящий материал.",
      ].join("\n"),
      diagrams: [
        {
          title: "Схема",
          mermaid: "graph TD;\n  Вход-->Обработка;\n  Обработка-->Результат;",
          caption: "Условная схема процесса",
        },
      ],
      links: [],
      newsHooks: [],
      priorReferences: input.priorMaterial.slice(0, 2).map((m) => ({
        programId: m.programId,
        lessonId: m.lessonId,
        title: m.lessonTitle,
        note: "Материал из предыдущей программы",
      })),
    });
  },

  async buildQuiz(input: BuildQuizInput) {
    const draft: QuizDraft = {
      questions: Array.from({ length: Math.max(1, Math.min(input.questionCount, 5)) }, (_, i) => ({
        id: `q${i + 1}`,
        kind: "single" as const,
        prompt: `Вопрос ${i + 1} по занятию «${input.lesson.title}»`,
        options: [
          { id: "a", text: "Верный вариант" },
          { id: "b", text: "Неверный вариант" },
          { id: "c", text: "Тоже неверный" },
        ],
        correctOptionIds: ["a"],
        expectedPoints: [],
        explanation: "Заглушка объяснения.",
      })),
    };
    return ok(draft);
  },

  async suggest(input: SuggestInput) {
    const excluded = new Set(input.exclude);
    const topic = input.context.topic.title;
    return ok(
      Array.from({ length: IDEA_POOL }, (_, i) => ideaOf(input.kind, topic, i + 1))
        .filter((idea) => !excluded.has(idea.title))
        .slice(0, input.count),
    );
  },

  async proposeSetup(input: SetupInput) {
    return ok(SETUP_OF[input.kind](input.title));
  },
});
