import { ensure, type Api, type App } from "@igor-ganov/e2e-toolkit";
import { sessionToken, toolCall } from "./coworker.js";

/**
 * The spec as the coworker for year recaps: it takes only recap jobs off the
 * queue over /mcp (`next_job` with kind "recap"), so no other spec's feed is
 * touched, and answers each with a recap that passes the server's rules
 * (services/api/src/recaps/check.ts).
 */
const API = `http://127.0.0.1:${process.env.E2E_API_PORT ?? "18787"}`;

/** Specs share one queue: every account that signed in has one recap job waiting, oldest first. */
const MAX_ROUNDS = 20;

interface Brief {
  readonly id: string;
  readonly instructions: string;
}

const field = (instructions: string, pattern: RegExp, what: string): string => {
  const found = pattern.exec(instructions)?.[1] ?? "";
  ensure.differ(found, "", `the brief's ${what}`);
  return found;
};

const block = (i: number, about: string) =>
  i % 4 === 1
    ? { kind: "heading", text: `Часть ${i}`, items: [], by: "", value: "" }
    : { kind: "paragraph", text: `${about}: что произошло за год, абзац ${i + 1}.`, items: [], by: "", value: "" };

/** A recap of the brief's topic and year: nine blocks, two months, five sources dated in the year. */
export const recapResult = (brief: Brief) => {
  const topicId = field(brief.instructions, /^TOPIC: id: (.+?) · /m, "topic");
  const title = field(brief.instructions, /^TOPIC: id: .+? · (.+?) \(level /m, "topic title");
  const year = Number(field(brief.instructions, /^YEAR: (\d{4})$/m, "year"));
  return {
    topic_id: topicId,
    year,
    title: `Итоги: ${title}`,
    gist: `Главное за ${year} год в теме «${title}».`,
    article: Array.from({ length: 9 }, (_, i) => block(i, title)),
    timeline: [
      { month: 3, text: `Весна: первый поворот в теме «${title}».` },
      { month: 10, text: "Осень: итог, к которому пришёл год." },
    ],
    sources: [1, 2, 3, 4, 5].map((n) => ({
      title: `Обзор ${n}`,
      url: `https://e2e.example/${brief.id}/recap-${n}`,
      published_at: `${year}-0${n}-15`,
    })),
  };
};

const readyCount = async (api: Api, token: string): Promise<number> => {
  const answer = await api.get(`${API}/recaps`, { headers: { Authorization: `Bearer ${token}` } });
  ensure.equal(answer.status, 200, "the account's recaps");
  return JSON.parse(answer.text).recaps.filter((entry: { status: string }) => entry.status === "ready").length;
};

const serveOne = async (api: Api): Promise<void> => {
  const claimed = await toolCall(api, "next_job", { kind: "recap" });
  const { job } = JSON.parse(claimed.text);
  ensure.equal(job?.kind, "recap", "a recap job waits");
  const submitted = await toolCall(api, "submit_result", { job_id: job.id, result: recapResult(job) });
  ensure.equal(submitted.isError, false, `the recap was accepted: ${submitted.text}`);
};

/** Serves recap jobs, whoever they belong to, until the signed-in account has `ready` recaps written. */
export const writeRecaps = async (api: Api, app: App, ready: number): Promise<void> => {
  const token = await sessionToken(app);
  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    if ((await readyCount(api, token)) >= ready) return;
    await serveOne(api);
  }
  ensure.atLeast(await readyCount(api, token), ready, "recaps written for the account");
};
