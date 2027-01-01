import { instantOf, type Recap } from "@pna/core";
import { describe, expect, it } from "vitest";
import { monthLabel, recapReading } from "./recap-view.js";

const recap: Recap = {
  id: "r1",
  topicId: "genoa",
  topicTitle: "Генуя",
  angle: "news",
  year: 2026,
  title: "Генуя: год порта",
  gist: "Главное",
  article: [{ kind: "paragraph", text: Array.from({ length: 400 }, () => "слово").join(" ") }],
  timeline: [{ month: 11, text: "Выборы" }, { month: 3, text: "Терминал" }],
  sources: [
    { title: "Il Secolo XIX", url: "https://www.ilsecoloxix.it/a", publishedAt: instantOf("2026-03-03T10:00:00.000Z") },
    { title: "", url: "https://genova24.it/b" },
  ],
  writtenAt: instantOf("2027-01-01T12:00:00.000Z"),
};

describe("recapReading", () => {
  it("reads a recap as an article: the topic in its kind, the reading time as its byline, no original link", () => {
    const view = recapReading(recap, new Date("2027-01-02T00:00:00Z"));
    expect(view.kind).toBe("Итоги года · Генуя");
    expect(view.byline).toBe("2 мин чтения");
    expect(recapReading({ ...recap, article: [] }).byline).toBe("2026");
    expect(view.item).toMatchObject({ title: "Генуя: год порта", summary: "Главное", url: "", publishedAt: null });
  });

  it("orders the months through the year and names them, and dates each source", () => {
    const view = recapReading(recap, new Date("2027-01-02T00:00:00Z"));
    expect(view.timeline).toEqual([
      { label: "Март", text: "Терминал" },
      { label: "Ноябрь", text: "Выборы" },
    ]);
    expect(view.sources).toEqual([
      { title: "Il Secolo XIX · 3 мар. 2026 г.", url: "https://www.ilsecoloxix.it/a" },
      { title: "https://genova24.it/b", url: "https://genova24.it/b" },
    ]);
  });

  it("names every month in the nominative", () => {
    expect(Array.from({ length: 12 }, (_, i) => monthLabel(i + 1))).toEqual([
      "Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь",
    ]);
  });
});
