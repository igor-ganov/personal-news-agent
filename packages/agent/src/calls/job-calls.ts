import { err, ok, type DigestPeriod } from "@pna/core";
import type { z } from "zod";
import type { StructuredCall } from "../anthropic/structured.js";
import type { AgentJobInputs, AgentJobKind, AgentJobRequest, AgentJobResults } from "../jobs/contract.js";
import type { ProviderResult } from "../ports/content-provider.js";
import { lastHeading, lastString } from "../progress/watch.js";
import { digestPrompt, digestSystem, DIGEST_TOOL } from "../prompts/digest.js";
import { lessonPrompt, lessonSystem, LESSON_TOOL } from "../prompts/lesson.js";
import { programPrompt, programSystem, PROGRAM_TOOL } from "../prompts/program.js";
import { quizPrompt, quizSystem, QUIZ_TOOL } from "../prompts/quiz.js";
import { discoverSourcesPrompt, discoverSourcesSystem, DISCOVER_SOURCES_TOOL } from "../prompts/sources.js";
import { digestSchema, toDigestDraft } from "../schemas/digest.js";
import { toolInputSchema } from "../schemas/json-schema.js";
import { lessonContentSchema, toLessonContentDraft } from "../schemas/lesson.js";
import { programDraftSchema, toProgramDraft } from "../schemas/program.js";
import { quizSchema, toQuizDraft } from "../schemas/quiz.js";
import { discoverSourcesSchema, toSourceCandidates } from "../schemas/sources.js";

/** How hard each kind of call should search. Longer windows warrant more digging. */
const DIGEST_SEARCHES: Record<DigestPeriod, number> = { day: 8, week: 12, month: 16, year: 20 };

/** One job kind: the structured call it makes and how its answer becomes a result. */
interface JobCall<K extends AgentJobKind, P> {
  readonly call: (input: AgentJobInputs[K]) => StructuredCall<P>;
  readonly toResult: (payload: P, input: AgentJobInputs[K]) => AgentJobResults[K];
}

/** Curried on the kind, so each entry is checked against its own input and result types. */
const jobCall =
  <K extends AgentJobKind>(_kind: K) =>
  <P>(spec: JobCall<K, P>): JobCall<K, P> =>
    spec;

/**
 * The one place a job's prompt, schema and limits live. The Anthropic provider
 * runs these calls itself; the coworker gets the same call as a brief and its
 * answer goes through the same schema, so both engines produce identical results.
 */
export const JOB_CALLS = {
  sources: jobCall("sources")({
    call: (input: AgentJobInputs["sources"]) => ({
      readItem: lastString("title"),
      system: discoverSourcesSystem(),
      prompt: discoverSourcesPrompt(input),
      toolName: DISCOVER_SOURCES_TOOL,
      toolDescription: "Report the sources found for this topic.",
      schema: discoverSourcesSchema,
      maxTokens: 8000,
      maxSearches: 8,
      blockedDomains: input.blockedHosts,
      effort: "medium",
    }),
    toResult: (payload: z.infer<typeof discoverSourcesSchema>) => toSourceCandidates(payload),
  }),
  digest: jobCall("digest")({
    call: (input: AgentJobInputs["digest"]) => ({
      readItem: lastString("title"),
      system: digestSystem(input.period),
      prompt: digestPrompt(input),
      toolName: DIGEST_TOOL,
      toolDescription: "Report the digest for the requested window.",
      schema: digestSchema,
      // Every item carries a whole article, not a paragraph.
      maxTokens: 32000,
      maxSearches: DIGEST_SEARCHES[input.period] ?? 8,
      // One full read per item it is likely to keep.
      maxFetches: DIGEST_SEARCHES[input.period] ?? 8,
      blockedDomains: input.blockedHosts,
      effort: "high",
    }),
    toResult: (payload: z.infer<typeof digestSchema>) => toDigestDraft(payload),
  }),
  program: jobCall("program")({
    call: (input: AgentJobInputs["program"]) => ({
      readItem: lastString("title"),
      system: programSystem(input.continuation),
      prompt: programPrompt(input),
      toolName: PROGRAM_TOOL,
      toolDescription: "Report the study program.",
      schema: programDraftSchema,
      maxTokens: 12000,
      maxSearches: 5,
      blockedDomains: [],
      effort: "high",
    }),
    toResult: (payload: z.infer<typeof programDraftSchema>, input: AgentJobInputs["program"]) =>
      toProgramDraft(payload, input.minutesPerSession),
  }),
  lesson: jobCall("lesson")({
    call: (input: AgentJobInputs["lesson"]) => ({
      readItem: lastHeading,
      system: lessonSystem(),
      prompt: lessonPrompt(input),
      toolName: LESSON_TOOL,
      toolDescription: "Report the finished lecture.",
      schema: lessonContentSchema,
      maxTokens: 16000,
      maxSearches: 10,
      blockedDomains: input.blockedHosts,
      effort: "xhigh",
    }),
    toResult: (payload: z.infer<typeof lessonContentSchema>, input: AgentJobInputs["lesson"]) =>
      toLessonContentDraft(payload, input.priorMaterial),
  }),
  quiz: jobCall("quiz")({
    call: (input: AgentJobInputs["quiz"]) => ({
      readItem: lastString("prompt"),
      system: quizSystem(),
      prompt: quizPrompt(input),
      toolName: QUIZ_TOOL,
      toolDescription: "Report the self-check questions.",
      schema: quizSchema,
      maxTokens: 8000,
      // The lecture is already in the prompt; searching again adds nothing.
      maxSearches: 0,
      blockedDomains: [],
      effort: "medium",
    }),
    toResult: (payload: z.infer<typeof quizSchema>) => toQuizDraft(payload),
  }),
} as const;

/**
 * The correlated view of the table. `JOB_CALLS[kind]` and `request.input` belong
 * together by construction, but TypeScript loses that pairing once the union is
 * indexed; this is the one line that restores it.
 */
export const jobCallFor = <K extends AgentJobKind>(kind: K): JobCall<K, unknown> =>
  (JOB_CALLS as unknown as { readonly [J in AgentJobKind]: JobCall<J, unknown> })[kind];

/**
 * Read first by the coworker: the instructions below were written for a model
 * that answers through a tool, and this says how that maps onto its own tools.
 */
export const COWORKER_NOTE = [
  "You are the coworker of the owner's Skill Grower app, working through its MCP connector.",
  "Use your own web search and web fetch tools for research, keeping to about the search budget.",
  "Wherever the instructions below say to call a tool to report the answer, instead call submit_result",
  "with this job's id and the answer object as result; it must match output_schema exactly (every field",
  "present, empty strings or lists where you have nothing). Call report_progress with one short Russian line",
  "at each milestone. If the job cannot be done, call fail_job with the reason in Russian.",
].join("\n");

/** What the coworker is handed for one job: everything the API call would have carried. */
export interface JobBrief {
  readonly instructions: string;
  readonly output_schema: Record<string, unknown>;
  /** Web searches the API path allows; the coworker keeps to about as many. */
  readonly searches: number;
  readonly blocked_hosts: readonly string[];
}

export const briefOf = (request: AgentJobRequest): JobBrief => {
  const call = jobCallFor(request.kind).call(request.input);
  return {
    instructions: `${COWORKER_NOTE}\n\n${call.system}\n\n---\n\n${call.prompt}`,
    output_schema: toolInputSchema(call.schema),
    searches: call.maxSearches,
    blocked_hosts: call.blockedDomains,
  };
};

const issuesOf = (error: z.ZodError): string =>
  error.issues.map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`).join("; ");

/** Checks an answer against the job's own schema and maps it exactly as the API path does. */
export const acceptResult = (
  request: AgentJobRequest,
  payload: unknown,
): ProviderResult<AgentJobResults[AgentJobKind]> => {
  const spec = jobCallFor(request.kind);
  const parsed = spec.call(request.input).schema.safeParse(payload);
  return parsed.success
    ? ok(spec.toResult(parsed.data, request.input))
    : err({ kind: "invalid-output", message: `The result does not match output_schema: ${issuesOf(parsed.error)}` });
};
