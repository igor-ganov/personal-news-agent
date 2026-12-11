import type { Digest, DigestId, DigestPeriod, TopicId } from "@pna/core";
import { afterEach, describe, expect, it } from "vitest";
import { capture, click, mount, query, queryAll, text, unmountAll } from "../testing/dom.js";
import { PnaDigestPanel } from "./pna-digest-panel.js";

const digest = (id: string, generatedAt: string, period: DigestPeriod = "day"): Digest => ({
  id: id as DigestId,
  topicId: "t1" as TopicId,
  period,
  window: { from: generatedAt as never, to: generatedAt as never },
  generatedAt: generatedAt as never,
  headline: `Заголовок ${id}`,
  summary: `Выжимка ${id}`,
  sections: [],
  sourceIds: [],
});

const newest = digest("d3", "2026-08-22T09:00:00.000Z");
const middle = digest("d2", "2026-08-21T09:00:00.000Z");
const oldest = digest("d1", "2026-08-20T09:00:00.000Z");

const render = async (over: Partial<PnaDigestPanel> = {}) => {
  const element = new PnaDigestPanel();
  Object.assign(element, over);
  return mount(element);
};

const openHeadline = (element: PnaDigestPanel): string | undefined =>
  (query(element, "pna-digest-view") as unknown as { digest?: Digest } | null)?.digest?.headline;

afterEach(unmountAll);

describe("pna-digest-panel — история", () => {
  it("says there is nothing yet before the first digest", async () => {
    const element = await render();
    expect(query(element, "ui-notice")?.getAttribute("tone")).toBe("empty");
  });

  it("shows the newest digest of the period", async () => {
    const element = await render({ digests: { day: [newest, middle, oldest] } });
    expect(openHeadline(element)).toBe("Заголовок d3");
  });

  it("lists the whole history, newest first", async () => {
    const element = await render({ digests: { day: [newest, middle, oldest] } });
    expect(text(element)).toContain("История — 3");
    expect(queryAll(element, ".history-items ui-chip")).toHaveLength(3);
  });

  it("hides the history strip when there is only one digest", async () => {
    const element = await render({ digests: { day: [newest] } });
    expect(query(element, ".history")).toBeNull();
  });

  it("asks to open an older digest, and shows the one the screen hands back", async () => {
    const element = await render({ digests: { day: [newest, middle, oldest] } });
    const asked = capture<string>(element, "digest-select");
    await click(element, queryAll(element, ".history-items ui-chip")[2] ?? null);
    expect(asked).toEqual(["d1"]);

    element.selected = "d1";
    await element.updateComplete;
    expect(openHeadline(element)).toBe("Заголовок d1");
  });

  it("choosing the newest asks for no particular digest, so a fresh one shows as soon as it arrives", async () => {
    const element = await render({ digests: { day: [newest, middle] }, selected: "d2" });
    const asked = capture<string>(element, "digest-select");
    await click(element, queryAll(element, ".history-items ui-chip")[0] ?? null);
    expect(asked).toEqual([""]);
  });

  it("shows the newest while no digest is chosen, and when the chosen one was pruned away", async () => {
    const element = await render({ digests: { day: [middle, oldest] } });
    expect(openHeadline(element)).toBe("Заголовок d2");

    element.digests = { day: [newest, middle, oldest] };
    await element.updateComplete;
    expect(openHeadline(element)).toBe("Заголовок d3");

    element.selected = "gone";
    await element.updateComplete;
    expect(openHeadline(element)).toBe("Заголовок d3");
  });

  it("asks for another period instead of switching on its own", async () => {
    const week = digest("w1", "2026-08-18T09:00:00.000Z", "week");
    const element = await render({ digests: { day: [newest], week: [week] } });
    const asked = capture<DigestPeriod>(element, "digest-period");
    await click(element, queryAll(element, ".periods ui-chip")[1] ?? null);
    expect(asked).toEqual(["week"]);
    expect(openHeadline(element)).toBe("Заголовок d3");

    element.period = "week";
    await element.updateComplete;
    expect(openHeadline(element)).toBe("Заголовок w1");
  });

  it("asks for a digest for the period on screen", async () => {
    const element = await render({ digests: { day: [newest] }, period: "month" });
    const events = capture<DigestPeriod>(element, "digest-request");
    await click(element, query(element, ".ask ui-button"));
    expect(events).toEqual(["month"]);
  });

  it("shows a per-period busy state without hiding the history", async () => {
    const element = await render({
      digests: { day: [newest, middle] },
      busyPeriods: ["day"],
    });
    expect(text(element)).toContain("Собираю…");
    expect(openHeadline(element)).toBe("Заголовок d3");
  });

  it("times a running digest instead of an anonymous spinner", async () => {
    const element = await render({ digests: {}, busyPeriods: ["day"] });
    element.busySince = { day: "2026-08-22T10:00:00Z" };
    await element.updateComplete;

    const status = query<HTMLElement & { label: string; since: string }>(element, "ui-task-status");
    expect(status?.label).toBe("Собираю дайджест");
    expect(status?.since).toBe("2026-08-22T10:00:00Z");
  });
});

describe("pna-digest-panel with nothing gathered yet", () => {
  it("says it in a few words and that the work does not need the app open", async () => {
    const element = new PnaDigestPanel();
    element.digests = {};
    await mount(element);
    const empty = element.shadowRoot!.querySelector("ui-notice")!;
    expect(empty.getAttribute("message")).toBe("Пока пусто. Соберётся на сервере — приложение можно закрыть.");
  });
});
