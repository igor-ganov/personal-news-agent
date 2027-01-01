import type { FeedClient } from "@pna/auth";
import type { FeedGateway } from "../ports/feed.js";
import { withToken, type TokenSource } from "./with-token.js";

/** The feed port over the account API; the token is read per call. */
export const createRemoteFeed = (client: FeedClient, sessions: TokenSource): FeedGateway => {
  const call = withToken(sessions);
  return {
    pushProfile: (profile) => call((token) => client.putProfile(token, profile)),
    list: (query) => call((token) => client.list(token, query)),
    item: (id) => call((token) => client.item(token, id)),
    refresh: () => call((token) => client.refresh(token)),
  };
};
