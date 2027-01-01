/**
 * FD-9: prints the one-shot migration that gives the owner's account the topics
 * of the feed request (2027-01-01). It only adds root topics that are absent,
 * never edits or removes one, and bumps the revision so every device merges
 * them on its next sync.
 *
 *   bun services/api/scripts/feed-topics.ts > services/api/migrations/0010_owner_feed_topics.sql
 */
import { createTopic, randomIds, systemClock, type FeedRole, type Topic, type TopicLevel } from "@pna/core";

/** The owner's document is the one that holds the first seeded topic (0005). */
const OWNER_MARKER = "topic_6c0ed593-1df9-4c3f-87af-6e0fe74b44c2";

interface Interest {
  readonly title: string;
  readonly brief: string;
  readonly focus: readonly (readonly [string, string])[];
  readonly excludes: readonly string[];
  readonly feed: FeedRole;
  readonly level: TopicLevel;
}

const INTERESTS: readonly Interest[] = [
  {
    title: "Политика",
    brief: "Что решают и меняют правительства: Европа, США, мир. Решения, выборы, законы и их последствия.",
    focus: [
      ["Евросоюз", "Решения ЕС, Еврокомиссия и Европарламент, что меняется для живущих в Европе."],
      ["США", "Политика США и её последствия для Европы и мира."],
      ["Международные отношения", "Союзы, саммиты, санкции, переговоры."],
    ],
    excludes: ["светская хроника политиков", "пересказ скандалов без последствий"],
    feed: "news",
    level: "intermediate",
  },
  {
    title: "Экономика",
    brief: "Макроэкономика и то, что она значит для людей: цены, работа, зарплаты, энергия, рынки.",
    focus: [
      ["Инфляция и ставки", "ЕЦБ, ФРС, цены и стоимость жизни."],
      ["Рынок труда", "Занятость, зарплаты, условия труда, автоматизация и ИИ."],
      ["Энергия и сырьё", "Газ, нефть, электричество, их цены и политика."],
    ],
    excludes: ["советы по инвестициям", "криптовалютный хайп"],
    feed: "news",
    level: "intermediate",
  },
  {
    title: "Рабочее движение",
    brief: "Профсоюзы, забастовки и борьба за права работников сегодня — и история рабочего движения, чтобы понимать, откуда всё пришло.",
    focus: [
      ["Забастовки и профсоюзы сейчас", "Италия (CGIL, USB), Европа, США: требования, итоги, переговоры."],
      ["Трудовое право", "Законы о труде, договоры, платформенная занятость."],
      ["История рабочего движения", "От Интернационалов до итальянского «жаркой осени» и русских рабочих движений: события, идеи, люди."],
    ],
    excludes: ["партийная агитация без фактов"],
    feed: "both",
    level: "intermediate",
  },
  {
    title: "Война в Украине",
    brief: "Что происходит на фронте, в переговорах и в тылу; факты с разных сторон и кто что утверждает.",
    focus: [
      ["Фронт", "Изменения линии фронта, удары, потери — по проверяемым источникам."],
      ["Переговоры и дипломатия", "Мирные инициативы, позиции сторон, гарантии безопасности."],
      ["Санкции и помощь", "Санкции против России, военная и финансовая помощь Украине."],
      ["Люди", "Беженцы, мобилизация, гуманитарная ситуация."],
    ],
    excludes: ["пропаганда без источников", "слухи из анонимных телеграм-каналов"],
    feed: "news",
    level: "intermediate",
  },
  {
    title: "Кризисы и другие войны",
    brief: "Вооружённые конфликты и кризисы в мире помимо Украины: что происходит, почему, чем грозит.",
    focus: [
      ["Ближний Восток", "Израиль и Газа, Ливан, Иран, Сирия, Йемен."],
      ["Африка", "Судан, Сахель, Конго и другие конфликты."],
      ["Азия", "Тайвань, Корея, Мьянма, Индия и Пакистан."],
      ["Гуманитарные кризисы", "Голод, беженцы, катастрофы."],
    ],
    excludes: ["конспирология"],
    feed: "news",
    level: "intermediate",
  },
  {
    title: "Россия",
    brief: "Что происходит в России: власть, репрессии, экономика, общество, жизнь людей.",
    focus: [
      ["Власть и репрессии", "Законы, приговоры, политзаключённые, цензура."],
      ["Экономика", "Санкции, бюджет, цены, рынок труда."],
      ["Общество", "Жизнь людей, протесты, эмиграция, культура."],
    ],
    excludes: ["государственная пропаганда без проверки"],
    feed: "news",
    level: "intermediate",
  },
  {
    title: "Италия",
    brief: "Политика, законы, экономика и общество Италии — то, что касается живущего в стране.",
    focus: [
      ["Правительство и законы", "Решения правительства и парламента, реформы."],
      ["Налоги и бюрократия", "Изменения в налогах, INPS, документы, права резидентов."],
      ["Общество", "Забастовки, транспорт, здравоохранение, события по стране."],
    ],
    excludes: ["футбол", "светская хроника"],
    feed: "news",
    level: "intermediate",
  },
  {
    title: "Генуя",
    brief: "Новости Генуи и Лигурии: город, транспорт, стройки, порт, администрация, события.",
    focus: [
      ["Городская жизнь", "Решения мэрии, районы, безопасность, услуги."],
      ["Транспорт и стройки", "AMT, поезда, автострады, Gronda, туннели, перекрытия."],
      ["Порт и работа", "Порт Генуи, предприятия, забастовки, рабочие места."],
      ["События", "Выставки, фестивали, что посмотреть в городе."],
    ],
    excludes: ["футбол"],
    feed: "news",
    level: "intermediate",
  },
  {
    title: "Программная инженерия",
    brief: "Рост как инженера: проектирование систем, качество кода, тестирование, надёжность, работа с legacy.",
    focus: [
      ["Проектирование систем", "Распределённые системы, данные, согласованность, масштабирование."],
      ["Качество и тесты", "Тестирование, рефакторинг, ревью, поддерживаемость."],
      ["Надёжность", "Наблюдаемость, инциденты, SRE-практики."],
    ],
    excludes: ["вводные статьи для новичков", "списки «10 советов»"],
    feed: "learning",
    level: "advanced",
  },
  {
    title: "Кибербезопасность",
    brief: "Безопасность приложений и инфраструктуры: атаки, защита, безопасная разработка — глубже, чем вход и ключи.",
    focus: [
      ["Безопасность приложений", "OWASP, уязвимости веба и API, безопасный код."],
      ["Цепочка поставок", "Зависимости, CI, подписи, SBOM."],
      ["Инфраструктура и облако", "Сети, Kubernetes, IAM, обнаружение атак."],
      ["Разбор инцидентов", "Как ломали реальные системы и что из этого следует."],
    ],
    excludes: ["реклама продуктов безопасности"],
    feed: "learning",
    level: "intermediate",
  },
  {
    title: "Бизнес",
    brief: "Как устроен и растёт бизнес: продукт, стратегия, финансы, продажи — для своих проектов и карьеры.",
    focus: [
      ["Продукт и стратегия", "Позиционирование, поиск рынка, ценообразование."],
      ["Финансы", "Юнит-экономика, бюджеты, налоги для малого бизнеса."],
      ["Своё дело", "Запуск проекта, первые клиенты, рост."],
    ],
    excludes: ["мотивационные истории успеха", "инфобизнес"],
    feed: "learning",
    level: "beginner",
  },
  {
    title: "Менеджмент",
    brief: "Управление командами и работой: лидерство, процессы, найм, развитие людей, техническое руководство.",
    focus: [
      ["Лидерство", "Решения, ответственность, обратная связь, доверие."],
      ["Команда и процессы", "Планирование, приоритеты, встречи, удалённая работа."],
      ["Техническое руководство", "Staff/tech lead, архитектурные решения, влияние без власти."],
    ],
    excludes: ["корпоративные лозунги"],
    feed: "learning",
    level: "intermediate",
  },
  {
    title: "Психология",
    brief: "Психология для жизни и работы: мышление, эмоции, отношения, мотивация, стресс — на научной основе.",
    focus: [
      ["Мышление и решения", "Когнитивные искажения, принятие решений."],
      ["Эмоции и стресс", "Регуляция эмоций, выгорание, устойчивость."],
      ["Отношения и общение", "Конфликты, переговоры, привязанность."],
      ["Мотивация и привычки", "Как меняется поведение, фокус, прокрастинация."],
    ],
    excludes: ["эзотерика", "поп-психология без исследований"],
    feed: "learning",
    level: "beginner",
  },
];

const ids = randomIds();
const now = systemClock.now();

const topicOf = (interest: Interest): Topic => {
  const created = createTopic(
    {
      parentId: null,
      title: interest.title,
      brief: interest.brief,
      focusAreas: interest.focus.map(([title, detail]) => ({ title, detail, weight: 3 })),
      excludes: interest.excludes,
      language: "ru",
      level: interest.level,
    },
    { ids, now },
  );
  if (!created.ok) throw new Error(`bad topic ${interest.title}`);
  return { ...created.value, feed: interest.feed };
};

const sql = (value: string): string => `'${value.replaceAll("'", "''")}'`;

/** Adds one topic to the owner's document unless a topic with that title is already there. */
const statementOf = (topic: Topic): string => `UPDATE documents
SET body = json_set(body, ${sql(`$.topics.${topic.id}`)}, json(${sql(JSON.stringify(topic))})),
    revision = revision + 1,
    updated_at = ${sql(now)}
WHERE json_extract(body, ${sql(`$.topics.${OWNER_MARKER}`)}) IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM json_each(json_extract(documents.body, '$.topics'))
    WHERE json_extract(value, '$.title') = ${sql(topic.title)} AND json_extract(value, '$.parentId') IS NULL
  );`;

process.stdout.write(`-- FD-9: the owner's feed topics (request of 2027-01-01).
--
-- Adds the root topics the owner asked for to his document only (the one
-- holding the first topic seeded by 0005), each unless a root topic of that
-- title already exists. Nothing is edited or removed; every added topic bumps
-- the revision, so devices merge it on their next sync.
--
-- Generated: bun services/api/scripts/feed-topics.ts

${INTERESTS.map(topicOf).map(statementOf).join("\n\n")}
`);
