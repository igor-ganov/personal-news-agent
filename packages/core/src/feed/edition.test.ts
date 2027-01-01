import { describe, expect, it } from "vitest";
import { instantOf } from "../time/instant.js";
import {
  buildEdition,
  editionProgress,
  editionTitle,
  markRead,
  READ_LOG_LIMIT,
  markableText,
  sectionOf,
  termsIn,
} from "./edition.js";
import type { FeedItem, FeedKind } from "./item.js";

const TODAY = "2027-01-01T05:45:00.000Z";
const YESTERDAY = "2026-12-31T05:45:00.000Z";

const words = (n: number): string => Array.from({ length: n }, () => "слово").join(" ");

const item = (id: string, topic: string, options: Partial<FeedItem> & { kind?: FeedKind } = {}): FeedItem => ({
  id,
  kind: "news",
  topicId: topic,
  topicTitle: topic,
  title: id,
  url: `https://x.example/${id}`,
  sourceTitle: "S",
  gist: "",
  article: [{ kind: "paragraph", text: words(400) }],
  concepts: [],
  buildsOn: [],
  sources: [],
  addedAt: instantOf(TODAY),
  ...options,
});

const ids = (items: readonly FeedItem[]): string[] => items.map((one) => one.id);

describe("sectionOf", () => {
  it.each([
    ["Война в Украине", "world", "Мир и война"],
    ["Кризисы и другие войны", "world", "Мир и война"],
    ["Политика", "world", "Мир и война"],
    ["Экономика", "economy", "Экономика и труд"],
    ["Рабочее движение", "economy", "Экономика и труд"],
    ["Labour history", "economy", "Экономика и труд"],
    ["Россия", "russia", "Россия"],
    ["Италия", "italy", "Италия"],
    ["Генуя", "italy", "Италия"],
    ["AI-агенты и LLM", "tech", "Инженерия и ИИ"],
    ["Программная инженерия", "tech", "Инженерия и ИИ"],
    ["Кибербезопасность", "tech", "Инженерия и ИИ"],
  ])("puts «%s» into %s", (title, key, section) => {
    expect(sectionOf("id", title)).toEqual({ key, title: section });
  });

  it("gives a topic no rule knows a section of its own, named by the topic", () => {
    expect(sectionOf("t-9", "Продвижение проектов")).toEqual({ key: "topic:t-9", title: "Продвижение проектов" });
  });
});

describe("buildEdition", () => {
  it("is nothing for an empty page", () => {
    expect(buildEdition([], new Set())).toBeUndefined();
  });

  it("takes the newest run only, and leads with the story the coworker marked", () => {
    const edition = buildEdition(
      [
        item("a", "Экономика"),
        item("b", "Генуя", { lead: true }),
        item("old", "Россия", { addedAt: instantOf(YESTERDAY) }),
      ],
      new Set(),
    );
    expect(edition?.lead?.id).toBe("b");
    expect(edition?.addedAt).toBe(TODAY);
    expect(ids(edition?.order ?? [])).toEqual(["b", "a"]);
  });

  it("falls back to the first story of the first section when no lead is marked", () => {
    const edition = buildEdition([item("eng", "AI-агенты"), item("war", "Война в Украине")], new Set());
    expect(edition?.lead?.id).toBe("war");
  });

  it("groups stories into sections in the paper's order, one full story per topic, the rest in brief", () => {
    const edition = buildEdition(
      [
        item("eng-1", "AI-агенты"),
        item("promo", "Продвижение проектов"),
        item("war-1", "Война в Украине", { lead: true }),
        item("war-2", "Война в Украине"),
        item("eco-1", "Экономика"),
        item("eco-2", "Экономика"),
        item("lab-1", "Рабочее движение"),
        item("it-1", "Италия"),
        item("ge-1", "Генуя"),
        item("crisis-1", "Кризисы"),
      ],
      new Set(),
    );
    expect(edition?.sections.map((s) => [s.title, ids(s.stories)])).toEqual([
      ["Мир и война", ["crisis-1"]],
      ["Экономика и труд", ["eco-1", "lab-1"]],
      ["Италия и Генуя", ["it-1", "ge-1"]],
      ["Инженерия и ИИ", ["eng-1"]],
      ["Продвижение проектов", ["promo"]],
    ]);
    expect(ids(edition?.brief ?? [])).toEqual(["war-2", "eco-2"]);
  });

  it("names a region section by its rule when it holds more than two topics", () => {
    const edition = buildEdition(
      [item("w", "Война", { lead: true }), item("a", "Италия"), item("b", "Генуя"), item("c", "Милан и Италия")],
      new Set(),
    );
    expect(edition?.sections.map((s) => s.title)).toEqual(["Италия"]);
  });

  it("shows the first learning item as the lesson between the sections, with its step on the track", () => {
    const track = "Программная инженерия";
    const edition = buildEdition(
      [
        item("w", "Война в Украине"),
        item("e", "Экономика"),
        item("r", "Россия"),
        item("lesson", track, { kind: "learning", topicId: "se" }),
        item("other", "Психология", { kind: "learning" }),
        item("older-1", track, { kind: "learning", topicId: "se", addedAt: instantOf(YESTERDAY) }),
        item("older-2", track, { kind: "learning", topicId: "se", addedAt: instantOf("2026-12-30T05:45:00.000Z") }),
      ],
      new Set(),
    );
    expect(edition?.lesson).toEqual({ item: expect.objectContaining({ id: "lesson" }), step: 3 });
    // Three sections under the lead: the lesson sits after the first two.
    expect(edition?.lessonAfter).toBe(2);
    expect(edition?.sections.flatMap((s) => ids(s.stories))).toEqual(["e", "r", "other"]);
    expect(ids(edition?.order ?? [])).toEqual(["w", "e", "r", "lesson", "other"]);
  });

  it("reads in order: lead, sections with the lesson in place, then the brief", () => {
    const edition = buildEdition(
      [
        item("w1", "Война в Украине"),
        item("w2", "Война в Украине"),
        item("e1", "Экономика"),
        item("l", "Психология", { kind: "learning" }),
      ],
      new Set(),
    );
    expect(ids(edition?.order ?? [])).toEqual(["w1", "e1", "l", "w2"]);
  });

  it("lists yesterday's unread items, not the read ones", () => {
    const edition = buildEdition(
      [
        item("today", "Россия"),
        item("y-read", "Россия", { addedAt: instantOf(YESTERDAY) }),
        item("y-unread", "Экономика", { addedAt: instantOf(YESTERDAY) }),
        item("older", "Экономика", { addedAt: instantOf("2026-12-29T05:45:00.000Z") }),
      ],
      new Set(["y-read"]),
    );
    expect(ids(edition?.yesterday ?? [])).toEqual(["y-unread"]);
  });
});

describe("editionProgress", () => {
  it("counts what is read and the minutes the rest takes", () => {
    const order = [item("a", "x"), item("b", "x"), item("c", "x", { article: [] })];
    expect(editionProgress(order, new Set(["a"]))).toEqual({ read: 1, total: 3, minutesLeft: 2, done: false });
  });

  it("says at least a minute while anything is unread, and done when all is", () => {
    const order = [item("a", "x", { article: [] })];
    expect(editionProgress(order, new Set())).toEqual({ read: 0, total: 1, minutesLeft: 1, done: false });
    expect(editionProgress(order, new Set(["a"]))).toEqual({ read: 1, total: 1, minutesLeft: 0, done: true });
  });
});

describe("editionTitle", () => {
  it.each([
    [5, "Утренний выпуск"],
    [14, "Утренний выпуск"],
    [15, "Вечерний выпуск"],
    [23, "Вечерний выпуск"],
    [2, "Вечерний выпуск"],
    [3, "Утренний выпуск"],
  ])("a run finished at %i h is the «%s»", (hour, title) => {
    expect(editionTitle(hour)).toBe(title);
  });
});

describe("markRead", () => {
  it("adds an id once, newest last", () => {
    expect(markRead(["a", "b"], "a")).toEqual(["b", "a"]);
    expect(markRead([], "a")).toEqual(["a"]);
  });

  it("keeps the newest ids only", () => {
    const full = Array.from({ length: READ_LOG_LIMIT }, (_, i) => `id-${i}`);
    const next = markRead(full, "new");
    expect(next).toHaveLength(READ_LOG_LIMIT);
    expect(next[0]).toBe("id-1");
    expect(next.at(-1)).toBe("new");
  });
});

describe("termsIn", () => {
  it("keeps the terms an item carries that its text has, first come first", () => {
    const terms = [
      { term: "веерные отключения", explanation: "По очереди." },
      { term: "нет в тексте", explanation: "—" },
    ];
    expect(termsIn("Ввели Веерные  отключения ночью", terms)).toEqual([terms[0]]);
  });

  it("finds a term only as whole words, never inside another word", () => {
    const ai = [{ term: "ИИ", explanation: "Искусственный интеллект." }];
    expect(termsIn("Обрыв линии связи", ai)).toEqual([]);
    expect(termsIn("Новый ИИ-помощник", ai)).toEqual(ai);
    expect(termsIn("Про ИИ.", ai)).toEqual(ai);
  });
});

describe("markableText", () => {
  it("is the text the app can mark a term in: the gist and the paragraphs, not lists, quotes or figures", () => {
    const text = markableText({
      gist: "Суть",
      article: [
        { kind: "paragraph", text: "Абзац" },
        { kind: "points", items: ["Пункт"] },
        { kind: "quote", text: "Цитата", by: "Автор" },
        { kind: "figure", value: "42", text: "Число" },
        { kind: "heading", text: "Заголовок" },
      ],
    });
    expect(text).toContain("Суть");
    expect(text).toContain("Абзац");
    for (const unmarked of ["Пункт", "Цитата", "Число", "Заголовок"]) expect(text).not.toContain(unmarked);
  });
});

describe("buildEdition — a topic with news and a lesson", () => {
  it("gives the section's story slot to the news, the lesson keeps its own place", () => {
    const edition = buildEdition(
      [
        item("lead", "Мир", { lead: true }),
        item("lesson-a", "Облако", { kind: "learning" }),
        item("lesson-b", "Облако", { kind: "learning" }),
        item("news", "Облако"),
      ],
      new Set(),
    );
    expect(edition?.sections.flatMap((section) => ids(section.stories))).toEqual(["news"]);
  });
});
