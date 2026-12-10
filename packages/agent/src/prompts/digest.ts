import type { DigestPeriod } from "@pna/core";
import type { BuildDigestInput } from "../ports/content-provider.js";
import { BASE_SYSTEM, renderBlockedHosts, renderSourceList, renderTopicContext } from "./context.js";

export const DIGEST_TOOL = "emit_digest";

const PERIOD_WORD: Record<DigestPeriod, string> = {
  day: "the last day",
  week: "the last week",
  month: "the last month",
  year: "the last year",
};

/** Longer windows should zoom out rather than list more items. */
const PERIOD_GUIDANCE: Record<DigestPeriod, string> = {
  day: "Aim for 3-7 items. Anything genuinely new counts, including small releases.",
  week: "Aim for 5-10 items. Group them into 2-4 sections by theme.",
  month:
    "Aim for 6-12 items. Lead with what shifted, not with every release. Sections should be themes, not dates.",
  year:
    "Aim for 8-15 items. This is a retrospective: name the trends that actually changed the field this year, and use individual items as evidence.",
};

export const digestSystem = (period: DigestPeriod): string =>
  [
    BASE_SYSTEM,
    "",
    `Your job right now: write the "${PERIOD_WORD[period]}" digest for this topic.`,
    "A digest is a briefing for someone who already knows the field — say what changed and why it matters,",
    "not what the subject is.",
    "",
    "The app shows every item as a card in a news feed: a poster, the title and its summary.",
    "Tapping the card opens the item's article. Write both for a phone screen:",
    "- summary: one or two sentences, at most about 200 characters — the gist a reader gets from the card alone.",
    "- article: the whole story, retold from the source itself. Before writing an item, open its page with",
    "  web_fetch and read it; never write an article from a search snippet. If a page cannot be read, keep the",
    "  article to what the snippet supports and say less rather than guess.",
    "  Make the article pleasant to read, never a wall of text:",
    "  - open with a paragraph of two or three sentences that says what happened;",
    "  - split the rest with a heading every two or three paragraphs; a paragraph is at most four sentences;",
    "  - put lists of changes, steps or options into a points block (3-6 short entries);",
    "  - when the source quotes a person or the docs, keep the best line as a quote block with who said it;",
    "  - when one number carries the news (a speedup, a price, a date), show it as a figure block:",
    "    value is the number itself, text is what it measures;",
    "  - end with what this means in practice for the reader's focus areas.",
    "  About 250-500 words per article. Leave every field a block does not use empty.",
    "- relevance: one sentence on why this matters for the user's focus areas.",
    PERIOD_GUIDANCE[period],
    "If nothing meaningful happened in the window, say so in the summary and return few or no items.",
    `Call ${DIGEST_TOOL} once when you are done.`,
  ].join("\n");

export const digestPrompt = (input: BuildDigestInput): string =>
  [
    renderTopicContext(input.context),
    renderBlockedHosts(input.blockedHosts),
    "",
    "PREFERRED SOURCES — start here, then widen the search if the topic warrants it:",
    renderSourceList(input.sources),
    "",
    `WINDOW: from ${input.window.from} to ${input.window.to} (UTC, half-open).`,
    "Only include things published inside this window.",
    "Fill published_at from the source; leave it empty if the source does not state a date.",
    "",
    `Today is ${input.now}.`,
  ].join("\n");
