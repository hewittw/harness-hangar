import Anthropic from "@anthropic-ai/sdk";
import type { BetaMessageStreamParams } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { GUIDE_MODEL, systemPrompt, userTurn, type GuideMode } from "./prompt";
import { TOOL_STATUS, guideTools, type GuideEvent, type ToolOutcome } from "./tools";

/**
 * The guide's tool loop: a manual streaming loop over the Messages API (beta namespace, for server-side
 * refusal fallbacks). It is bounded on every axis: MAX_TURNS model calls, MAX_TOKENS per call, the tool
 * handlers' own call cap, and the route's cap on the request text. Text deltas stream to `emit` as they
 * arrive; a proposal or skill draft ends the request right away (no extra model call to wrap up).
 *
 * The client is injected so tests run the loop against a fake. Nothing here logs prompts or content.
 */

export const MAX_TURNS = 6;
export const MAX_TOKENS = 8_000;
const MAX_STREAM_RETRIES = 2;

/** The slice of the SDK client the loop uses. `new Anthropic()` satisfies it. */
export interface GuideStream {
  on(event: "text", listener: (delta: string) => void): unknown;
  finalMessage(): Promise<Anthropic.Beta.BetaMessage>;
}
export interface GuideClient {
  beta: {
    messages: {
      stream(body: BetaMessageStreamParams, options?: { signal?: AbortSignal }): GuideStream;
    };
  };
}

export type GuideRun = {
  client: GuideClient;
  mode: GuideMode;
  message: string;
  tools: { run(name: string, input: unknown): Promise<ToolOutcome> };
  emit: (e: GuideEvent) => void;
  signal?: AbortSignal;
};

/** The request body for one turn. Exported for tests. */
export function turnParams(mode: GuideMode, messages: Anthropic.Beta.BetaMessageParam[]): BetaMessageStreamParams {
  return {
    model: GUIDE_MODEL,
    max_tokens: MAX_TOKENS,
    // If Claude Sonnet 5.5 declines, the API retries on a fallback model inside the same call.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    // Thinking is left at the model default (adaptive). Effort: medium for the multi-step harness lookups, low for one-shot skill drafts.
    output_config: { effort: mode === "skill" ? "low" : "medium" },
    // Tools and system prompt are stable, so they cache; top-level cache_control also caches the growing conversation between turns.
    system: [{ type: "text", text: systemPrompt(mode), cache_control: { type: "ephemeral" } }],
    cache_control: { type: "ephemeral" },
    tools: guideTools(mode),
    messages,
  };
}

/** Run one guide request to the end. Throws SDK errors (the route turns them into a friendly message). */
export async function runGuide({ client, mode, message, tools, emit, signal }: GuideRun): Promise<void> {
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: userTurn(mode, message) }];
  let retries = 0;

  for (let turn = 0; turn < MAX_TURNS; turn++) {
    emit({ type: "status", message: turn === 0 ? "Thinking…" : "Still working…" });
    let msg: Anthropic.Beta.BetaMessage;
    try {
      const stream = client.beta.messages.stream(turnParams(mode, messages), { signal });
      stream.on("text", (delta) => emit({ type: "text", text: delta }));
      msg = await stream.finalMessage();
      retries = 0;
    } catch (err) {
      if (signal?.aborted) return;
      // A tool input the SDK couldn't parse, or a dropped connection: re-issue the same turn a couple of times.
      // API errors (auth, rate limit, bad request) are not retried here.
      if (err instanceof Anthropic.APIError || retries >= MAX_STREAM_RETRIES) throw err;
      retries++;
      turn--;
      continue;
    }

    if (msg.stop_reason === "refusal") {
      emit({ type: "error", message: "The guide can't help with that request. Try describing your project another way." });
      return;
    }
    const uses = msg.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
    if (!uses.length) return; // A plain answer (already streamed).
    if (msg.stop_reason === "max_tokens") {
      // A tool input cut off at max_tokens can still parse; never run it.
      emit({ type: "error", message: "The guide's answer got too long. Try a shorter, more specific description." });
      return;
    }

    messages.push({ role: "assistant", content: msg.content });
    const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
    let finished = false;
    for (const use of uses) {
      emit({ type: "status", message: TOOL_STATUS[use.name] ?? "Working…" });
      let out: ToolOutcome;
      try {
        out = await tools.run(use.name, use.input);
      } catch (e) {
        console.error("guide tool failed", use.name, e instanceof Error ? e.name : typeof e);
        out = { content: "That lookup failed. Continue without it.", isError: true };
      }
      if (out.event) emit(out.event);
      if (out.final && !out.isError) finished = true;
      results.push({ type: "tool_result", tool_use_id: use.id, content: out.content, ...(out.isError ? { is_error: true } : {}) });
    }
    if (finished) return;
    messages.push({ role: "user", content: results });
  }
  emit({ type: "error", message: "The guide took too many steps. Try again with a shorter, more specific description." });
}

/** A plain message for a failed guide request. Logs the error's class and status only (never bodies). */
export function guideErrorMessage(err: unknown): string {
  if (err instanceof Anthropic.APIError) {
    console.error("guide api error", err.constructor.name, err.status ?? "no status");
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
      return "The AI guide isn't set up correctly on this server yet. Everything else keeps working.";
    }
    if (err instanceof Anthropic.RateLimitError) return "The guide is busy right now. Try again in a minute.";
    if (err instanceof Anthropic.BadRequestError) return "The guide couldn't handle this request. Try a shorter description.";
    return "The guide couldn't reach Claude just now. Try again in a minute.";
  }
  console.error("guide error", err instanceof Error ? err.name : typeof err);
  return "Something went wrong in the guide. Try again in a minute.";
}
