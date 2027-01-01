import type { RecapClient } from "@pna/auth";
import type { RecapGateway } from "../ports/recaps.js";
import { withToken, type TokenSource } from "./with-token.js";

/** The recaps port over the account API; the token is read per call. */
export const createRemoteRecaps = (client: RecapClient, sessions: TokenSource): RecapGateway => {
  const call = withToken(sessions);
  return {
    list: () => call((token) => client.list(token)),
    item: (id) => call((token) => client.item(token, id)),
    refresh: () => call((token) => client.refresh(token)),
  };
};
