import { instantOf, ok, type Recap, type RecapEntry, type RecapList } from "@pna/core";
import { describe, expect, it } from "vitest";
import type { RecapGateway } from "../ports/recaps.js";
import { harness } from "../testing/harness.js";
import { loadRecap, loadRecaps, refreshRecaps } from "./recaps.js";

const AT = instantOf("2027-01-01T12:00:00.000Z");
const ready: RecapEntry = { topicId: "genoa", topicTitle: "Генуя", year: 2026, status: "ready", id: "r1", title: "Год", gist: "Суть", writtenAt: AT };
const queued: RecapEntry = { topicId: "ai", topicTitle: "ИИ", year: 2026, status: "queued" };
const LIST: RecapList = { year: 2026, recaps: [ready, queued] };
const RECAP: Recap = {
  id: "r1", topicId: "genoa", topicTitle: "Генуя", angle: "news", year: 2026, title: "Год", gist: "Суть",
  article: [], timeline: [], sources: [], writtenAt: AT,
};

const recording = () => {
  const calls: string[] = [];
  const gateway: RecapGateway = {
    list: async () => (calls.push("list"), ok(LIST)),
    item: async (id) => (calls.push(`item ${id}`), ok(RECAP)),
    refresh: async () => (calls.push("refresh"), ok(LIST)),
  };
  const h = harness();
  return { calls, ctx: { ...h.ctx, deps: { ...h.ctx.deps, recaps: gateway } } };
};

describe("recap use cases", () => {
  it("say recaps come from the server when there is no account", async () => {
    const { ctx } = harness();
    const listed = await loadRecaps(ctx);
    expect(listed.ok).toBe(false);
    expect(!listed.ok && listed.error.message).toMatch(/войдите/);
  });

  it("list the year and order the next recap", async () => {
    const { ctx, calls } = recording();
    expect(await loadRecaps(ctx)).toEqual(ok(LIST));
    expect(await refreshRecaps(ctx)).toEqual(ok(LIST));
    expect(calls).toEqual(["list", "refresh"]);
  });

  it("open a recap by topic and year: straight by its id when known, otherwise through the list", async () => {
    const { ctx, calls } = recording();
    expect(await loadRecap(ctx, { topicId: "genoa", year: 2026, id: "r1" })).toEqual(ok({ entry: undefined, recap: RECAP }));
    expect(calls).toEqual(["item r1"]);
    expect(await loadRecap(ctx, { topicId: "genoa", year: 2026 })).toEqual(ok({ entry: ready, recap: RECAP }));
    expect(calls).toEqual(["item r1", "list", "item r1"]);
  });

  it("answer a recap still being written with its entry, and an unknown one with an error", async () => {
    const { ctx } = recording();
    expect(await loadRecap(ctx, { topicId: "ai", year: 2026 })).toEqual(ok({ entry: queued }));
    const missing = await loadRecap(ctx, { topicId: "nope", year: 2026 });
    expect(!missing.ok && missing.error.kind).toBe("not_found");
  });
});
