import { z } from "zod";
import type { GuideEvent } from "./tools";

/**
 * The wire format between the browser and POST /api/guide: a small JSON request, and a reply that
 * streams one JSON object per line. Client-safe; used by the route and by the guide UI.
 */

export const MAX_MESSAGE_CHARS = 1_000;

export const GUIDE_NOT_SET_UP = "The AI guide isn't set up on this server yet.";

/** What the website shows instead of the guide when the server has no API key: calm, not an apology. */
export const AI_HELP_SOON = "AI help is coming soon";

/** Shown when the reply stream ends without the server's final "done" (for example, the server hit its time limit). */
export const GUIDE_STOPPED_EARLY = "The guide took too long and stopped before it finished. Try again, maybe with a shorter description.";

/** Shown when the guide finished without a proposal, a draft, an answer or an error. */
export const GUIDE_NO_ANSWER = "The guide stopped without an answer. Try again.";

export const guideRequest = z.object({
  mode: z.enum(["harness", "skill"]),
  message: z.string().trim().min(1).max(MAX_MESSAGE_CHARS),
});
export type GuideRequest = z.infer<typeof guideRequest>;

export const encodeEvent = (e: GuideEvent) => `${JSON.stringify(e)}\n`;

const KNOWN = new Set(["text", "rewind", "status", "proposal", "skill", "error", "done"]);

/** Split a growing buffer into complete lines; returns the events and the unfinished remainder. */
export function parseLines(buffer: string): { events: GuideEvent[]; rest: string } {
  const lines = buffer.split("\n");
  const rest = lines.pop() ?? "";
  const events: GuideEvent[] = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    try {
      const e = JSON.parse(line) as GuideEvent;
      if (e && typeof e === "object" && KNOWN.has(e.type)) events.push(e);
    } catch {
      // A malformed line is skipped; the stream carries on.
    }
  }
  return { events, rest };
}

/**
 * Ask the guide from the browser. Calls `onEvent` for each streamed event. Errors that happen before the
 * stream starts arrive as one event: { type: "unavailable" } when the server has no API key, otherwise
 * { type: "error" } with the server's plain message (signed out, daily cap reached, too long...).
 */
export async function askGuide(
  req: GuideRequest,
  onEvent: (e: GuideEvent | { type: "unavailable"; message: string }) => void,
  signal?: AbortSignal,
): Promise<void> {
  let res: Response;
  try {
    res = await fetch("/api/guide", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req),
      signal,
    });
  } catch {
    if (signal?.aborted) return;
    onEvent({ type: "error", message: "Couldn't reach Hangar. Check your connection and try again." });
    return;
  }
  if (!res.ok || !res.body) {
    let message = "The guide couldn't answer just now. Try again in a minute.";
    let code = "";
    try {
      const body = (await res.json()) as { error?: string; message?: string };
      if (body.message) message = body.message;
      code = body.error ?? "";
    } catch {}
    if (res.status === 503 && code === "not_configured") onEvent({ type: "unavailable", message });
    else onEvent({ type: "error", message });
    return;
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let sawDone = false;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const { events, rest } = parseLines(buffer);
      buffer = rest;
      for (const e of events) {
        if (e.type === "done") sawDone = true;
        onEvent(e);
      }
    }
  } catch {
    if (signal?.aborted) return;
    onEvent({ type: "error", message: "The connection dropped. Try again." });
    return;
  }
  const { events } = parseLines(buffer + "\n");
  for (const e of events) {
    if (e.type === "done") sawDone = true;
    onEvent(e);
  }
  if (!sawDone && !signal?.aborted) {
    // The server always ends with "done"; a stream that ends without it was cut off (time limit, crash).
    onEvent({ type: "error", message: GUIDE_STOPPED_EARLY });
    onEvent({ type: "done" });
  }
}
