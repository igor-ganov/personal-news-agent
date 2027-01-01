import type { JobsClient, RemoteJob } from "@pna/auth";
import { err, ok, readSetup, readSuggestions } from "@pna/core";
import { appError } from "../errors.js";
import type { JobView, JobsGateway } from "../ports/jobs.js";
import { withToken as tokenCall, type TokenSource } from "./with-token.js";

export type { TokenSource } from "./with-token.js";

const toView = (job: RemoteJob): JobView => ({
  id: job.id,
  key: job.key,
  kind: job.kind,
  status: job.status,
  meta: job.meta,
  result: job.result,
  error: job.error,
  progress: job.progress,
  ...(job.createdAt ? { createdAt: job.createdAt } : {}),
});

/**
 * The jobs port over the account API.
 *
 * The token is read per call rather than captured: signing out and back in
 * during a session must not leave the gateway using a dead one.
 */
export const createRemoteJobs = (client: JobsClient, sessions: TokenSource): JobsGateway => {
  const withToken = tokenCall(sessions);

  return {
    async list() {
      const listed = await withToken((token) => client.list(token));
      return listed.ok ? ok(listed.value.map(toView)) : listed;
    },

    async submit(submission) {
      const submitted = await withToken((token) => client.submit(token, submission));
      return submitted.ok ? ok(toView(submitted.value)) : submitted;
    },

    dismiss: (id) => withToken((token) => client.dismiss(token, id)),

    credentials: () => withToken((token) => client.providerKey(token)),

    setCredentials: (apiKey, model) =>
      withToken((token) => client.setProviderKey(token, apiKey, model)),

    async suggest(request) {
      const answered = await withToken((token) => client.suggest(token, request));
      return answered.ok ? ok(readSuggestions(answered.value)) : answered;
    },

    async setup(request) {
      const answered = await withToken((token) => client.setup(token, request));
      if (!answered.ok) return answered;
      const setup = readSetup(request.kind, answered.value);
      return setup ? ok(setup) : err(appError("server", "Сервер вернул непонятные настройки"));
    },
  };
};
