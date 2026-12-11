import {
  blacklistedHosts,
  err,
  feedableSources,
  feedSince,
  ok,
  periodOf,
  sourcesOfTopic,
  toEpochMs,
  topicContextOf,
  topicSince,
  type DigestDraft,
  type Instant,
  type Result,
  type TopicId,
} from "@pna/core";
import type { AppContext } from "../container.js";
import { domainError, type AppError } from "../errors.js";
import { runGeneration, type Generation, type GenerationRequest } from "./jobs.js";

/**
 * How many digests to keep per topic and period.
 *
 * A digest is content the user asked for and may want to re-read, so the
 * history is kept rather than overwritten. The cap exists because the whole
 * state is one serialised document: twenty per period is a long trail for a
 * personal app while staying far away from the storage quota.
 */
export const DIGEST_HISTORY = 20;

export const digestTaskKey = (topicId: TopicId): string => `digest:${topicId}`;

export interface GenerateDigestInput {
  readonly topicId: TopicId;
  /** "Новости с": defaults to where the topic's last digest ended. */
  readonly since?: Instant;
  /** The feed request this digest belongs to, when gathered for the feed. */
  readonly batch?: string;
}

/**
 * Describes the digest to produce.
 *
 * Building the request is separate from running it because the same
 * description is used twice: once to start the work, and once — as the job's
 * `meta` — to file the answer when it comes back, possibly on another device.
 */
export const digestRequest = (
  ctx: AppContext,
  input: GenerateDigestInput,
): Result<GenerationRequest<"digest">, AppError> => {
  const state = ctx.store.getState();
  const context = topicContextOf(state.topics, input.topicId);
  if (!context.ok) return err(domainError(context.error));

  const now = ctx.deps.clock.now();
  const from = input.since ?? topicSince(state.digests, input.topicId, now);
  if (toEpochMs(from) > toEpochMs(now)) return err(domainError("since-in-future"));

  const all = sourcesOfTopic(state.sources, input.topicId);
  const sources = feedableSources(all);
  const window = { from, to: now };
  const period = periodOf(window);

  return ok({
    key: digestTaskKey(input.topicId),
    kind: "digest",
    input: {
      context: context.value,
      period,
      window,
      sources,
      blockedHosts: blacklistedHosts(all),
      now,
    },
    meta: {
      topicId: input.topicId,
      period,
      window,
      sourceIds: sources.map((s) => s.id),
      ...(input.batch ? { batch: input.batch } : {}),
    },
  });
};

/**
 * Produces the digest for a window and files it under the topic.
 *
 * Only active sources are handed to the provider — muted ones stay out of the
 * result without being forgotten, and blacklisted ones are turned into a hard
 * block list for the search.
 */
export const generateDigest = async (
  ctx: AppContext,
  input: GenerateDigestInput,
): Promise<Result<Generation<DigestDraft>, AppError>> => {
  const request = digestRequest(ctx, input);
  if (!request.ok) return request;
  return runGeneration(ctx, request.value);
};

/**
 * The feed: every topic gathered over one shared window — since where the last
 * feed ended, or a chosen moment — and marked as one batch, which the feed
 * screen then merges. Topics run side by side; one failing does not stop the rest.
 */
export const generateFeed = (
  ctx: AppContext,
  since?: Instant,
): Promise<Result<Generation<DigestDraft>, AppError>[]> => {
  const state = ctx.store.getState();
  const from = since ?? feedSince(state.digests, ctx.deps.clock.now());
  const batch = ctx.deps.ids.next("feed");
  return Promise.all(
    Object.values(state.topics).map((topic) => generateDigest(ctx, { topicId: topic.id, since: from, batch })),
  );
};
