import { ok, type DigestDraft, type DigestItem } from "@pna/core";
import type { ContentProvider } from "../ports/content-provider.js";

/** Finds the poster picture of a page; "" when it has none or cannot be read. */
export type PosterFinder = (pageUrl: string) => Promise<string>;

/** Meta tags that name a page's picture, best first. */
const POSTER_TAGS = ["og:image:secure_url", "og:image", "og:image:url", "twitter:image", "twitter:image:src"] as const;

const META = /<meta\b[^>]*>/gi;
const ATTRIBUTE = /([a-z:-]+)\s*=\s*("([^"]*)"|'([^']*)')/gi;

const ENTITIES: Readonly<Record<string, string>> = { "&amp;": "&", "&quot;": '"', "&#39;": "'", "&lt;": "<", "&gt;": ">" };

const decode = (value: string): string => value.replace(/&(amp|quot|#39|lt|gt);/g, (entity) => ENTITIES[entity] ?? entity);

const attributesOf = (tag: string): ReadonlyMap<string, string> =>
  new Map([...tag.matchAll(ATTRIBUTE)].map((match) => [match[1]!.toLowerCase(), decode(match[3] ?? match[4] ?? "")]));

/** An absolute https address, or undefined for anything else. */
const secureUrl = (value: string, base?: string): string | undefined => {
  try {
    const url = new URL(value.trim(), base);
    return url.protocol === "https:" ? url.href : undefined;
  } catch {
    return undefined;
  }
};

/** The poster of an HTML page, resolved against the page; "" when there is none. */
export const posterOf = (html: string, pageUrl: string): string => {
  const named = new Map(
    [...html.matchAll(META)]
      .map((match) => attributesOf(match[0]))
      .map((attributes) => [(attributes.get("property") ?? attributes.get("name") ?? "").toLowerCase(), attributes.get("content") ?? ""] as const)
      .filter(([name, content]) => name.length > 0 && content.length > 0)
      .reverse(),
  );
  const found = POSTER_TAGS.map((tag) => named.get(tag)).find((content) => content !== undefined);
  return (found && secureUrl(found, pageUrl)) ?? "";
};

/** The head is all a poster needs; reading stops there or at this many bytes. */
const MAX_BYTES = 256 * 1024;
const TIMEOUT_MS = 6_000;

const readHead = async (body: ReadableStream<Uint8Array>): Promise<string> => {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let html = "";
  let bytes = 0;
  while (bytes < MAX_BYTES && !/<\/head>/i.test(html)) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    html += decoder.decode(value, { stream: true });
  }
  await reader.cancel().catch(() => undefined);
  return html;
};

/**
 * A poster finder over `fetch`. It reads only https pages, only as far as the
 * head, and gives up within seconds: a missing picture costs a placeholder,
 * a stuck request would cost the whole digest.
 */
export const findPoster =
  (fetcher: typeof globalThis.fetch): PosterFinder =>
  async (pageUrl) => {
    const page = secureUrl(pageUrl);
    if (!page) return "";
    try {
      const response = await fetcher(page, {
        headers: { accept: "text/html", "user-agent": "Mozilla/5.0 (compatible; SkillGrower/1.0)" },
        redirect: "follow",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const isHtml = (response.headers.get("content-type") ?? "").includes("html");
      if (!response.ok || !isHtml || !response.body) return "";
      return posterOf(await readHead(response.body), response.url || page);
    } catch {
      return "";
    }
  };

const withPoster = async (item: DigestItem, find: PosterFinder): Promise<DigestItem> => {
  if (item.imageUrl) return item;
  const imageUrl = await find(item.url);
  return imageUrl ? { ...item, imageUrl } : item;
};

/** Gives every item of a finished digest the picture of the page it retells. */
export const attachPosters = async (draft: DigestDraft, find: PosterFinder): Promise<DigestDraft> => ({
  ...draft,
  sections: await Promise.all(
    draft.sections.map(async (section) => ({
      ...section,
      items: await Promise.all(section.items.map((item) => withPoster(item, find))),
    })),
  ),
});

/**
 * A provider whose digests come with posters: each item gets the picture of
 * the page it retells, looked up after the model is done, since the model only
 * ever sees page text.
 */
export const withPosters = (provider: ContentProvider, find: PosterFinder): ContentProvider => ({
  ...provider,
  async buildDigest(input, options) {
    const result = await provider.buildDigest(input, options);
    return result.ok ? ok(await attachPosters(result.value, find)) : result;
  },
});
