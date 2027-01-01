import type { FeedItem, FeedKind, FeedProfile, FeedStatus, Instant, Result } from "@pna/core";
import type { AppError } from "../errors.js";

/** Which part of the feed to read; every field narrows it, none means all of it. */
export interface FeedQuery {
  readonly kind?: FeedKind;
  /** A root topic's id. */
  readonly topic?: string;
  /** Items added at or after this instant. */
  readonly since?: Instant;
}

export interface FeedPage {
  readonly items: readonly FeedItem[];
  readonly status: FeedStatus;
}

/**
 * The feed the server builds for the account (FD-1, FD-5, FD-8). The app owns
 * the interests and sends them as a profile; the server owns what it found.
 */
export interface FeedGateway {
  pushProfile(profile: FeedProfile): Promise<Result<FeedStatus, AppError>>;
  list(query: FeedQuery): Promise<Result<FeedPage, AppError>>;
  item(id: string): Promise<Result<FeedItem, AppError>>;
  /** Orders a run now; the coworker takes it on its next round. */
  refresh(): Promise<Result<FeedStatus, AppError>>;
}
