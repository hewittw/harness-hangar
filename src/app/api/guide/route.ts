import { auth } from "@clerk/nextjs/server";
import { guideRequest, encodeEvent, GUIDE_NOT_SET_UP } from "@/lib/guide/protocol";
import { guideErrorMessage, runGuide } from "@/lib/guide/run";
import { createToolHandlers, type GuideEvent } from "@/lib/guide/tools";
import { GUIDE_ALL_SUBJECT, guideLimitMessage, guideRestingMessage, secondsUntilReset } from "@/lib/limits";
import { guideClient, guideConfigured, guideDeps } from "@/lib/server/guide";
import { underRateLimit } from "@/lib/server/usage";

/**
 * POST /api/guide: the AI guide. Signed-in only.
 * Body: { mode: "harness" | "skill", message: string } (a few KB at most).
 * Replies with a stream of JSON lines (GuideEvent): text deltas, status lines, then a proposal or a
 * skill draft, then { type: "done" }. The model's tools only read the signed-in person's data and the
 * Marketplace; nothing is written here. Errors before the stream starts are JSON with a status code:
 * 401 signed out, 400 bad body, 413 too big, 503 not set up, 429 daily cap reached.
 */

// Up to MAX_TURNS model calls of a few seconds each. runGuide stops itself at DEADLINE_MS (90 s) and says so,
// so the platform never cuts the stream off silently.
export const maxDuration = 120;

const MAX_BODY_BYTES = 4_000;

const json = (status: number, body: { error: string; message: string }, headers?: HeadersInit) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });

export async function POST(req: Request) {
  const { userId } = await auth();
  if (!userId) return json(401, { error: "unauthorized", message: "Sign in to use the AI guide." });

  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) return json(413, { error: "too_large", message: "That's too long. Keep it to a few sentences." });
  const raw = await req.text();
  if (Buffer.byteLength(raw) > MAX_BODY_BYTES) return json(413, { error: "too_large", message: "That's too long. Keep it to a few sentences." });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json(400, { error: "bad_request", message: "That request isn't valid. Reload the page and try again." });
  }
  const parsed = guideRequest.safeParse(body);
  if (!parsed.success) {
    const tooLong = parsed.error.issues.some((i) => i.code === "too_big");
    return json(400, { error: "bad_request", message: tooLong ? "That's too long. Keep it to a few sentences." : "Type a short description first." });
  }

  if (!guideConfigured()) return json(503, { error: "not_configured", message: GUIDE_NOT_SET_UP });

  // Counted before calling the API. Fails closed: if the counter can't be checked, no paid call is made.
  if (!(await underRateLimit(userId, "guide", { failClosed: true }))) {
    const wait = secondsUntilReset("guide");
    return json(429, { error: "daily_limit", message: guideLimitMessage(wait) }, { "Retry-After": String(wait) });
  }
  // Then the global daily cap across all users (#38), so many free accounts can't multiply the spend. Also fails closed.
  if (!(await underRateLimit(GUIDE_ALL_SUBJECT, "guide_all", { failClosed: true }))) {
    const wait = secondsUntilReset("guide_all");
    return json(429, { error: "daily_limit", message: guideRestingMessage(wait) }, { "Retry-After": String(wait) });
  }

  const { mode, message } = parsed.data;
  const client = guideClient();
  const tools = createToolHandlers(guideDeps(userId), mode);
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const emit = (e: GuideEvent) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(encodeEvent(e)));
        } catch {
          open = false; // The browser went away.
        }
      };
      try {
        await runGuide({ client, mode, message, tools, emit, signal: req.signal });
      } catch (err) {
        if (!req.signal.aborted) emit({ type: "error", message: guideErrorMessage(err) });
      }
      emit({ type: "done" });
      if (open) controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
