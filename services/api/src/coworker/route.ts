import type { PosterFinder } from "@pna/agent";
import { Hono } from "hono";
import type { JobStore } from "../jobs/db.js";
import { JOB_TOOLS, type CoworkerTool, type JobHandler, type ToolAnswer, type ToolDeps } from "./tools.js";

const VERSIONS = new Set(["2025-03-26", "2025-06-18", "2025-11-25"]);
const LATEST = "2025-11-25";
const SERVER = { name: "skill-grower", title: "Skill Grower: feed and learning", version: "1" };
const INSTRUCTIONS =
  "Jobs of the owner's Skill Grower app (news feed, learning material, digests, lessons). " +
  "Call next_job, do the work it describes, submit_result; repeat until next_job says the queue is empty.";

export interface CoworkerDeps {
  readonly store: JobStore;
  /** Accepted Bearer keys: the current one and, during a rotation, the previous one. */
  readonly keys: readonly string[];
  readonly findPoster: PosterFinder;
  readonly handlers?: Readonly<Record<string, JobHandler>>;
  /** Tools beyond the job tools (the feed report). */
  readonly extraTools?: readonly CoworkerTool[];
}

interface RpcRequest {
  readonly id: string | number | undefined;
  readonly method: string;
  readonly params: Record<string, unknown>;
}

type RpcResult = { readonly result: unknown } | { readonly error: { readonly code: number; readonly message: string } };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const rpcRequestOf = (value: unknown): RpcRequest | undefined => {
  if (!isRecord(value) || value["jsonrpc"] !== "2.0" || typeof value["method"] !== "string") return undefined;
  const id = value["id"];
  return {
    id: typeof id === "string" || typeof id === "number" ? id : undefined,
    method: value["method"],
    params: isRecord(value["params"]) ? value["params"] : {},
  };
};

/** Constant-time comparison, so a wrong key takes as long as a right one. */
const sameSecret = (a: string, b: string): boolean => {
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  let diff = left.length ^ right.length;
  for (let i = 0; i < Math.max(left.length, right.length); i += 1) diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  return diff === 0;
};

const authorised = (header: string | undefined, keys: readonly string[]): boolean => {
  const presented = header?.startsWith("Bearer ") ? header.slice(7).trim() : "";
  return presented.length > 0 && keys.filter((key) => key.length > 0).some((key) => sameSecret(presented, key));
};

const contentOf = (answer: ToolAnswer): RpcResult => ({
  result: { content: [{ type: "text", text: answer.text }], isError: answer.isError ?? false },
});

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const toolsOf = (deps: CoworkerDeps): ReadonlyMap<string, CoworkerTool> =>
  new Map([...JOB_TOOLS, ...(deps.extraTools ?? [])].map((tool) => [tool.name, tool]));

const callTool = async (deps: CoworkerDeps, params: Record<string, unknown>): Promise<RpcResult> => {
  const tool = toolsOf(deps).get(typeof params["name"] === "string" ? params["name"] : "");
  if (!tool) return { error: { code: -32602, message: "Unknown tool" } };
  const toolDeps: ToolDeps = { store: deps.store, findPoster: deps.findPoster, ...(deps.handlers ? { handlers: deps.handlers } : {}) };
  const args = isRecord(params["arguments"]) ? params["arguments"] : {};
  return contentOf(await tool.run(toolDeps, args).catch((error: unknown): ToolAnswer => ({ text: messageOf(error), isError: true })));
};

const HANDLERS: Readonly<Record<string, (deps: CoworkerDeps, params: Record<string, unknown>) => Promise<RpcResult>>> = {
  initialize: async (_deps, params) => ({
    result: {
      protocolVersion: [String(params["protocolVersion"] ?? "")].find((one) => VERSIONS.has(one)) ?? LATEST,
      capabilities: { tools: { listChanged: false } },
      serverInfo: SERVER,
      instructions: INSTRUCTIONS,
    },
  }),
  ping: async () => ({ result: {} }),
  "tools/list": async (deps) => ({
    result: { tools: [...toolsOf(deps).values()].map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) },
  }),
  "tools/call": callTool,
};

/**
 * CW-1, CW-2: the coworker's MCP endpoint — stateless Streamable HTTP with JSON
 * answers. Every request must carry one of the configured keys; with none
 * configured nothing gets in.
 */
export const coworkerApp = (deps: CoworkerDeps): Hono => {
  const app = new Hono();
  app.post("/", async (c) => {
    if (!authorised(c.req.header("Authorization"), deps.keys)) return c.json({ error: "unauthorized" }, 401);
    const request = rpcRequestOf(await c.req.json().catch(() => undefined));
    if (!request) return c.json({ jsonrpc: "2.0", error: { code: -32600, message: "Invalid Request" } }, 400);
    if (request.id === undefined) return c.body(null, 202);
    const handler = HANDLERS[request.method];
    const reply = handler ? await handler(deps, request.params) : { error: { code: -32601, message: "Method not found" } };
    return c.json({ jsonrpc: "2.0", id: request.id, ...reply });
  });
  app.get("/", (c) => c.json({ error: "Use POST" }, 405));
  return app;
};
