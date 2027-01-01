import { err, flatMapResult, mapResult, ok, type Setup } from "@pna/core";
import type {
  GenerationOptions,
  ProviderError,
  ProviderResult,
  SetupInput,
  SuggestInput,
  ContentProvider,
} from "../ports/content-provider.js";
import { jobCallFor } from "../calls/job-calls.js";
import type { AgentJobInputs, AgentJobKind, AgentJobResults } from "../jobs/contract.js";
import { suggestPrompt, suggestSystem, SUGGEST_TOOL } from "../prompts/suggest.js";
import { suggestSchema, toSuggestions } from "../schemas/suggest.js";
import { setupPrompt, setupSystem, SETUP_TOOL } from "../prompts/setup.js";
import { SETUP_SCHEMAS, toSetup } from "../schemas/setup.js";
import { sdkErrorMapper, structuralErrorMapper, type ErrorMapper } from "./errors.js";
import { DEFAULT_MODEL } from "./models.js";
import { loadAnthropicSdk } from "./sdk.js";
import { runStructured, type MessagesClient } from "./structured.js";

export interface AnthropicProviderConfig {
  readonly apiKey: string;
  readonly model?: string;
  /**
   * Custom fetch. Useful when the host wants requests to leave the WebView
   * through a native transport instead of the browser stack.
   */
  readonly fetch?: typeof globalThis.fetch;
  readonly maxIterations?: number;
  /**
   * Allows the SDK to run inside a WebView. The app is local-first: the key
   * belongs to the user and never leaves their device except to Anthropic, so
   * there is no server to hide it behind.
   */
  readonly allowBrowser?: boolean;
}

const UNREADABLE_SETUP: ProviderError = {
  kind: "invalid-output",
  message: "Не получилось разобрать предложенные настройки",
};

interface Runtime {
  readonly client: MessagesClient;
  readonly mapError: ErrorMapper;
}

type RuntimeResolver = () => Promise<Runtime>;

interface ProviderOptions {
  readonly model?: string;
  readonly maxIterations?: number;
}

const buildProvider = (resolve: RuntimeResolver, options: ProviderOptions): ContentProvider => {
  const runner = async (): Promise<{
    client: MessagesClient;
    config: { model: string; maxIterations?: number; mapError: ErrorMapper };
  }> => {
    const { client, mapError } = await resolve();
    return {
      client,
      config: {
        model: options.model ?? DEFAULT_MODEL,
        ...(options.maxIterations === undefined ? {} : { maxIterations: options.maxIterations }),
        mapError,
      },
    };
  };

  /** The job kinds run straight from the shared call table, the same one the coworker is briefed from. */
  const runJobCall = async <K extends AgentJobKind>(
    kind: K,
    input: AgentJobInputs[K],
    options?: GenerationOptions,
  ): Promise<ProviderResult<AgentJobResults[K]>> => {
    const { client, config } = await runner();
    const spec = jobCallFor(kind);
    const result = await runStructured(client, config, spec.call(input), options?.onProgress);
    return mapResult(result, (payload) => spec.toResult(payload, input));
  };

  return {
    id: "anthropic",

    discoverSources: async (input, options) =>
      mapResult(await runJobCall("sources", input, options), (found) => [...found]),
    buildDigest: (input, options) => runJobCall("digest", input, options),
    draftProgram: (input, options) => runJobCall("program", input, options),
    writeLesson: (input, options) => runJobCall("lesson", input, options),
    buildQuiz: (input, options) => runJobCall("quiz", input, options),

    async suggest(input: SuggestInput) {
      const { client, config } = await runner();
      const result = await runStructured(client, config, {
        system: suggestSystem(),
        prompt: suggestPrompt(input),
        toolName: SUGGEST_TOOL,
        toolDescription: "Report the ideas.",
        schema: suggestSchema,
        maxTokens: 6000,
        // Answered while the user waits: knowledge, not research.
        maxSearches: 0,
        blockedDomains: [],
        effort: "low",
      });
      return mapResult(result, toSuggestions);
    },

    async proposeSetup(input: SetupInput): Promise<ProviderResult<Setup>> {
      const { client, config } = await runner();
      const result = await runStructured(client, config, {
        system: setupSystem(),
        prompt: setupPrompt(input),
        toolName: SETUP_TOOL,
        toolDescription: "Report the proposed settings.",
        schema: SETUP_SCHEMAS[input.kind],
        maxTokens: 3000,
        // Answered the moment the user leaves the name field: knowledge, not research.
        maxSearches: 0,
        blockedDomains: [],
        effort: "low",
      });
      return flatMapResult(result, (payload) => {
        const setup = toSetup(input.kind)(payload);
        return setup ? ok(setup) : err(UNREADABLE_SETUP);
      });
    },
  };
};

/**
 * The Claude-backed content provider.
 *
 * The SDK is imported the first time a call is made, not at module load, so the
 * app starts without it. Everything after that is ordinary SDK usage, including
 * its typed error classes.
 */
export const createAnthropicProvider = (config: AnthropicProviderConfig): ContentProvider => {
  let runtime: Promise<Runtime> | null = null;

  const resolve: RuntimeResolver = () =>
    (runtime ??= (async () => {
      const sdk = await loadAnthropicSdk();
      const client = new sdk.default({
        apiKey: config.apiKey,
        ...(config.fetch ? { fetch: config.fetch } : {}),
        ...(config.allowBrowser ? { dangerouslyAllowBrowser: true } : {}),
      });
      return { client, mapError: sdkErrorMapper(sdk) };
    })());

  return buildProvider(resolve, {
    ...(config.model === undefined ? {} : { model: config.model }),
    ...(config.maxIterations === undefined ? {} : { maxIterations: config.maxIterations }),
  });
};

/**
 * The same provider over a client supplied by the caller — how tests drive the
 * whole thing without a network, and how a host can plug in its own transport.
 */
export const createAnthropicProviderWith = (
  client: MessagesClient,
  options: ProviderOptions = {},
): ContentProvider =>
  buildProvider(async () => ({ client, mapError: structuralErrorMapper }), options);
