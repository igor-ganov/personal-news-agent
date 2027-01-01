import { describe, expect, it } from "vitest";
import { createRecapClient, readRecap, readRecapEntry } from "./recaps.js";
import { createTransport } from "./transport.js";

const serving = (answer: unknown, status = 200) => {
  const seen: { url: string; method: string; auth: string }[] = [];
  const transport = createTransport({
    baseUrl: "https://api.example",
    fetch: async (url, init) => {
      seen.push({ url, method: init?.method ?? "GET", auth: new Headers(init?.headers).get("Authorization") ?? "" });
      return Response.json(answer, { status });
    },
  });
  return { client: createRecapClient(transport), seen };
};

const ready = {
  topicId: "genoa",
  topicTitle: "Генуя",
  year: 2026,
  status: "ready",
  id: "r1",
  title: "Генуя: год",
  gist: "Главное",
  writtenAt: "2027-01-01T12:00:00.000Z",
};

const recap = {
  id: "r1",
  topicId: "genoa",
  topicTitle: "Генуя",
  angle: "news",
  year: 2026,
  title: "Генуя: год",
  gist: "Главное",
  article: [{ kind: "paragraph", text: "Текст" }, { kind: "video" }],
  timeline: [{ month: 3, text: "Март" }, { month: "x" }],
  sources: [{ title: "Il Secolo XIX", url: "https://www.ilsecoloxix.it/a", publishedAt: "2026-03-01T00:00:00.000Z" }, { title: 1 }],
  writtenAt: "2027-01-01T12:00:00.000Z",
};

describe("createRecapClient", () => {
  it("lists the year and every entry with the token, dropping what it cannot read", async () => {
    const { client, seen } = serving({ year: 2026, recaps: [ready, { topicId: "ai", topicTitle: "ИИ", year: 2026, status: "queued" }, { status: "odd" }] });
    const answer = await client.list("tok");
    expect(seen[0]).toEqual({ url: "https://api.example/recaps", method: "GET", auth: "Bearer tok" });
    expect(answer).toEqual({
      ok: true,
      value: {
        year: 2026,
        recaps: [ready, { topicId: "ai", topicTitle: "ИИ", year: 2026, status: "queued" }],
      },
    });
  });

  it("reads one recap by its id, keeping only the blocks, months and sources it understands", async () => {
    const { client, seen } = serving({ recap });
    const answer = await client.item("tok", "r/1");
    expect(seen[0]?.url).toBe("https://api.example/recaps/r%2F1");
    expect(answer.ok && answer.value).toEqual({
      ...recap,
      article: [{ kind: "paragraph", text: "Текст" }],
      timeline: [{ month: 3, text: "Март" }],
      sources: [recap.sources[0]],
    });
  });

  it("orders the next missing recap and reads the list it answers", async () => {
    const { client, seen } = serving({ year: 2026, recaps: [] }, 202);
    const answer = await client.refresh("tok");
    expect(seen[0]?.method).toBe("POST");
    expect(seen[0]?.url).toBe("https://api.example/recaps/refresh");
    expect(answer).toEqual({ ok: true, value: { year: 2026, recaps: [] } });
  });

  it("says the answer is unreadable when a recap is not one", async () => {
    const { client } = serving({ recap: { id: 1 } });
    expect((await client.item("tok", "r1")).ok).toBe(false);
  });
});

describe("readers", () => {
  it("never read a half-typed entry or recap", () => {
    expect(readRecapEntry({ topicId: "a", year: "2026", status: "ready" })).toBeUndefined();
    expect(readRecap({ ...recap, writtenAt: "not a date" })).toBeUndefined();
  });
});
