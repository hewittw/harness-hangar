import Anthropic from "@anthropic-ai/sdk";
import type { BetaMessageStreamParams } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { GUIDE_MODEL, systemPrompt, userTurn, type GuideMode } from "./prompt";
import { TOOL_STATUS, guideTools, type GuideEvent, type ToolOutcome } from "./tools";

/**
 * The guide's tool loop: a manual streaming loop over the Messages API (beta namespace, for server-side
 * refusal fallbacks). It is bounded on every axis: MAX_TURNS model calls, MAX_TOKENS per call, a wall-clock
 * DEADLINE_MS for the whole request (well under the route's maxDuration), the tool handlers' own call cap,
 * and the route's cap on the request text. Text deltas stream to `emit` as they arrive; a proposal or skill
 * draft ends the request right away (no extra model call to wrap up).
 *
 * The client is injected so tests run the loop against a fake. Nothing here logs prompts or content.
 */

export const MAX_TURNS = 6;
/**
 * Adaptive thinking counts toward max_tokens, and a full propose_harness input (many parts, each with a
 * "why") is long, so leave plenty of room. Streaming means no HTTP timeout risk; the wall-clock deadline
 * below is what really bounds a turn.
 */
export const MAX_TOKENS = 32_000;
/**
 * The whole request (every turn, retry and tool call) stops after this long. The route's maxDuration is
 * 120 s; stopping at 90 s leaves time to send a clear "took too long" message before the platform cuts us off.
 */
export const DEADLINE_MS = 90_000;
const MAX_STREAM_RETRIES = 2;

export const TOO_LONG_MESSAGE = "The guide took too long and stopped. Try again, maybe with a shorter, more specific description.";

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
  /** Overrides DEADLINE_MS (tests). */
  deadlineMs?: number;
};

const KEEP_BEFORE_FALLBACK = new Set(["text", "fallback"]);

/**
 * The content to act on and to echo back after a server-side fallback. If the first model declined
 * mid-response, `content` holds its partial output, then a `fallback` block, then the fallback model's
 * output. Per the API docs: keep text blocks before the last `fallback` block, drop everything else before it
 * (thinking, tool_use, ...), keep the `fallback` block where it is, and only run tool calls after it.
 * Without a fallback block the content is returned unchanged. Exported for tests.
 */
export function afterFallback(content: Anthropic.Beta.BetaContentBlock[]): {
  echo: Anthropic.Beta.BetaContentBlock[];
  uses: Anthropic.Beta.BetaToolUseBlock[];
} {
  const boundary = content.findLastIndex((b) => b.type === "fallback");
  const echo = boundary < 0 ? content : content.filter((b, i) => i >= boundary || KEEP_BEFORE_FALLBACK.has(b.type));
  const uses = content.filter((b, i): b is Anthropic.Beta.BetaToolUseBlock => i > boundary && b.type === "tool_use");
  return { echo, uses };
}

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
export async function runGuide({ client, mode, message, tools, emit, signal, deadlineMs = DEADLINE_MS }: GuideRun): Promise<void> {
  const deadline = new AbortController();
  const timer = setTimeout(() => deadline.abort(), deadlineMs);
  const stop = signal ? AbortSignal.any([signal, deadline.signal]) : deadline.signal;
  try {
    await loop({ client, mode, message, tools, emit, signal: stop });
  } catch (err) {
    if (signal?.aborted) return;
    if (deadline.signal.aborted) {
      emit({ type: "error", message: TOO_LONG_MESSAGE });
      return;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
  if (deadline.signal.aborted && !signal?.aborted) emit({ type: "error", message: TOO_LONG_MESSAGE });
}

async function loop({ client, mode, message, tools, emit, signal }: Omit<GuideRun, "deadlineMs">): Promise<void> {
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: userTurn(mode, message) }];
  let retries = 0;

  for (let turn = 0; turn < MAX_TURNS; turn++) {
    if (signal?.aborted) return;
    emit({ type: "status", message: turn === 0 ? "Thinking…" : "Still working…" });
    let msg: Anthropic.Beta.BetaMessage;
    // Characters of text shown during this attempt, so a retry can take them back instead of showing them twice.
    let shown = 0;
    try {
      const stream = client.beta.messages.stream(turnParams(mode, messages), { signal });
      stream.on("text", (delta) => {
        shown += delta.length;
        emit({ type: "text", text: delta });
      });
      msg = await stream.finalMessage();
      retries = 0;
    } catch (err) {
      if (signal?.aborted) throw err; // Stopped by the person or the deadline; runGuide decides what to say.
      // A tool input the SDK couldn't parse, or a dropped connection: re-issue the same turn a couple of times.
      // API errors (auth, rate limit, bad request) are not retried here.
      if (err instanceof Anthropic.APIError || retries >= MAX_STREAM_RETRIES) throw err;
      if (shown) emit({ type: "rewind", chars: shown });
      retries++;
      turn--;
      continue;
    }

    if (msg.stop_reason === "refusal") {
      emit({ type: "error", message: "The guide can't help with that request. Try describing your project another way." });
      return;
    }
    const { echo, uses } = afterFallback(msg.content);
    if (!uses.length) return; // A plain answer (already streamed).
    if (msg.stop_reason === "max_tokens") {
      // A tool input cut off at max_tokens can still parse; never run it.
      emit({ type: "error", message: "The guide's answer got too long. Try a shorter, more specific description." });
      return;
    }

    messages.push({ role: "assistant", content: echo });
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
