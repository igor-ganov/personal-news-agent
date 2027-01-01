import { ensure, type Api, type App } from "@igor-ganov/e2e-toolkit";

/**
 * The spec as the coworker: it takes feed jobs off the queue over /mcp, the way
 * the Claude session does every hour, and answers each with a result that
 * passes the server's feed rules (services/api/src/feed/check.ts).
 */
const API = `http://127.0.0.1:${process.env.E2E_API_PORT ?? "18787"}`;
const KEY = "e2e-coworker-key";
const SESSION_KEY = "pna.session.v1";
const HOUR_MS = 3_600_000;

/** Specs share one queue; each of them may have a feed job waiting before ours. */
const MAX_ROUNDS = 12;

interface Brief {
  readonly id: string;
  readonly kind: string;
  readonly instructions: string;
}

interface Entry {
  readonly id: string;
  readonly title: string;
}

export const toolCall = async (api: Api, name: string, args: Readonly<Record<string, unknown>>): Promise<{ text: string; isError: boolean }> => {
  const answer = await api.post(`${API}/mcp`, {
    headers: { Authorization: `Bearer ${KEY}`, Accept: "application/json, text/event-stream" },
    json: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } },
  });
  ensure.equal(answer.status, 200, `the coworker's ${name} call`);
  const { result } = JSON.parse(answer.text);
  return { text: result.content[0].text, isError: result.isError };
};

/** The topics of one section of the brief (`- id: <id> · <title> (level …)`). */
const entries = (section: string): readonly Entry[] =>
  [...section.matchAll(/^- id: (.+?) · (.+?) \(level /gm)].map(([, id = "", title = ""]) => ({ id, title }));

const sections = (instructions: string): { news: readonly Entry[]; learning: readonly Entry[] } => {
  const [, afterNews = ""] = instructions.split("NEWS QUOTAS:");
  const [news = "", afterTracks = ""] = afterNews.split("LEARNING TRACKS:");
  const [tracks = ""] = afterTracks.split("ALREADY SHOWN");
  return { news: entries(news), learning: entries(tracks) };
};

const paragraphs = (n: number, about: string) =>
  Array.from({ length: n }, (_, i) =>
    i % 3 === 1
      ? { kind: "heading", text: `Раздел ${i}`, items: [], by: "", value: "" }
      : { kind: "paragraph", text: `${about}: абзац ${i + 1}.`, items: [], by: "", value: "" },
  );

/** What the spec's coworker writes in the margin (NT-1): the lead story carries a note and an explained term. */
export const MARGINS = {
  lead: 1,
  note: "Пригодится: из-за этого могут задержать выкладку в пятницу",
  term: "веерные отключения",
  explanation: "Свет отключают по очереди в разных районах, чтобы сеть не перегрузилась.",
  lessonNote: "Объясняет термин из сегодняшних новостей",
  /** How the lead's gist begins. */
  gistStart: /^Операторы ввели/,
} as const;

const gistOf = (title: string, i: number): string =>
  i === MARGINS.lead ? `Операторы ввели ${MARGINS.term} в теме «${title}».` : `Что произошло в теме «${title}».`;

/** A result with one story per news topic and one item per learning track; the first track gets a compilation. */
export const feedResult = (brief: Brief, now: number) => {
  const { news, learning } = sections(brief.instructions);
  const page = (path: string): string => `https://e2e.example/${brief.id}/${path}`;
  return {
    news: news.map((topic, i) => ({
      topic_id: topic.id,
      title: `Новость: ${topic.title}`,
      url: page(`news-${i}`),
      source_title: "E2E Times",
      published_at: new Date(now - HOUR_MS).toISOString(),
      gist: gistOf(topic.title, i),
      article: paragraphs(3, topic.title),
      note: i === MARGINS.lead ? MARGINS.note : "",
      terms: i === MARGINS.lead ? [{ term: MARGINS.term, explanation: MARGINS.explanation }] : [],
    })),
    learning: learning.map((track, i) => ({
      track_id: track.id,
      format: i === 0 ? "compilation" : "article",
      title: i === 0 ? `Подборка: ${track.title}` : `Урок: ${track.title}`,
      url: i === 0 ? "" : page(`learn-${i}`),
      source_title: i === 0 ? "" : "E2E Journal",
      gist: `Следующий шаг в направлении «${track.title}».`,
      article: paragraphs(i === 0 ? 6 : 4, track.title),
      concepts: [`Понятие ${i + 1}`],
      builds_on: [],
      sources:
        i === 0
          ? [
              { title: "Первоисточник A", url: page("source-a") },
              { title: "Первоисточник B", url: page("source-b") },
            ]
          : [],
      note: i === 1 ? MARGINS.lessonNote : "",
      terms: [],
    })),
    gaps: [],
    lead: news.length > MARGINS.lead ? page(`news-${MARGINS.lead}`) : news.length > 0 ? page("news-0") : "",
  };
};

const ownFeedSize = async (api: Api, token: string): Promise<number> => {
  const answer = await api.get(`${API}/feed`, { headers: { Authorization: `Bearer ${token}` } });
  ensure.equal(answer.status, 200, "the account's feed");
  return JSON.parse(answer.text).items.length;
};

/** Claims the next job, which must be a feed job while ours waits, and answers it. */
const serveOne = async (api: Api): Promise<void> => {
  // Only feed jobs: every signed-in spec also has a recap job waiting, which is not ours to take here.
  const claimed = await toolCall(api, "next_job", { kind: "feed" });
  const { job } = JSON.parse(claimed.text);
  ensure.equal(job?.kind, "feed", "a feed job comes first while one waits");
  const submitted = await toolCall(api, "submit_result", { job_id: job.id, result: feedResult(job, Date.now()) });
  ensure.equal(submitted.isError, false, `the feed result was accepted: ${submitted.text}`);
};

/** The signed-in account's session token, as the app keeps it. */
export const sessionToken = async (app: App): Promise<string> => {
  const token = await app.run((key) => String(JSON.parse(globalThis.localStorage.getItem(key) ?? "{}").token ?? ""), SESSION_KEY);
  ensure.differ(token, "", "the session token");
  return token;
};

/**
 * Runs coworker rounds until the signed-in account's own feed has items. Every
 * round serves one feed job, whoever it belongs to, exactly as the coworker
 * would; only feed jobs are ever taken, so no other spec's work is touched.
 */
export const actAsCoworker = async (api: Api, app: App): Promise<void> => {
  const token = await sessionToken(app);
  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    if ((await ownFeedSize(api, token)) > 0) return;
    await serveOne(api);
  }
  ensure.above(await ownFeedSize(api, token), 0, "items in the account's feed");
};
