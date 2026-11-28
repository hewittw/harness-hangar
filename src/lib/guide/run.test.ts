import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import { catalogProvider } from "../marketplace/providers";
import { GUIDE_MODEL } from "./prompt";
import { MAX_TOKENS, MAX_TURNS, TOO_LONG_MESSAGE, afterFallback, guideErrorMessage, runGuide, turnParams, type GuideClient } from "./run";
import { createToolHandlers, type GuideDeps, type GuideEvent } from "./tools";
import { fixture } from "./test-fixtures";

/**
 * The tool loop against a fake client: no network, no API key. Each scripted turn is either a message
 * (text chunks streamed through on("text"), then content blocks) or an error to throw.
 */
type Block =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: unknown }
  | { type: "thinking"; thinking: string; signature: string }
  | { type: "fallback"; [k: string]: unknown };
/** A scripted turn: a message, an error to throw, a stream that streams some text and then breaks, or one that hangs until aborted. */
type Turn = { text?: string[]; content?: Block[]; stop?: string } | Error | { breakAfter: string[] } | "hang";

function fakeClient(turns: Turn[]) {
  const calls: Anthropic.Beta.BetaMessageParam[][] = [];
  const params: unknown[] = [];
  const client: GuideClient = {
    beta: {
      messages: {
        stream(body, options) {
          params.push(body);
          calls.push(structuredClone(body.messages));
          const turn = turns.shift();
          let onText: (d: string) => void = () => {};
          return {
            on(_e, cb) {
              onText = cb;
              return this;
            },
            async finalMessage() {
              if (!turn) throw new Error("no more scripted turns");
              if (turn instanceof Error) throw turn;
              if (turn === "hang") {
                return new Promise<never>((_, reject) => {
                  const signal = options?.signal;
                  if (signal?.aborted) return reject(new Anthropic.APIUserAbortError());
                  signal?.addEventListener("abort", () => reject(new Anthropic.APIUserAbortError()));
                });
              }
              if ("breakAfter" in turn) {
                for (const t of turn.breakAfter) onText(t);
                throw new Error("connection dropped");
              }
              for (const t of turn.text ?? []) onText(t);
              const content = [...(turn.text?.length ? [{ type: "text", text: turn.text.join("") }] : []), ...(turn.content ?? [])];
              const stop = turn.stop ?? (content.some((b) => b.type === "tool_use") ? "tool_use" : "end_turn");
              return { id: "msg", type: "message", role: "assistant", model: GUIDE_MODEL, content, stop_reason: stop, stop_sequence: null, usage: {} } as never;
            },
          };
        },
      },
    },
  };
  return { client, calls, params };
}

const items = catalogProvider();
function deps(): GuideDeps {
  const f = fixture();
  return {
    listHarnesses: async () => f.harnesses,
    loadParts: async (ids) => f.ownParts.filter((p) => ids.includes(p.harness_id)),
    searchMarketplace: () => items.slice(0, 3),
    getItem: (slug) => items.find((i) => i.slug === slug),
  };
}

const use = (id: string, name: string, input: unknown): Block => ({ type: "tool_use", id, name, input });
const proposal = {
  name: "Lab",
  description: "Lab Python",
  summary: "Fits your lab.",
  from_my_harnesses: [{ ref: "H1-1", why: "Keeps changes honest." }],
  marketplace: [{ slug: items[0].slug, why: "Useful." }],
  new_rules: [{ text: "Use uv.", why: "One setup." }],
};

async function run(turns: Turn[], mode: "harness" | "skill" = "harness", opts: { deadlineMs?: number; signal?: AbortSignal } = {}) {
  const { client, calls, params } = fakeClient(turns);
  const events: GuideEvent[] = [];
  await runGuide({ client, mode, message: "a setup for my lab's Python projects", tools: createToolHandlers(deps(), mode), emit: (e) => events.push(e), ...opts });
  return { events, calls, params };
}

describe("runGuide", () => {
  it("looks things up, streams text, and ends on the proposal without another model call", async () => {
    const { events, calls } = await run([
      { text: ["Let me look ", "at your harnesses."], content: [use("t1", "list_my_harnesses", {}), use("t2", "search_marketplace", { query: "python" })] },
      { content: [use("t3", "get_harness_parts", { harness: "H1" })] },
      { text: ["Here's a plan."], content: [use("t4", "propose_harness", proposal)] },
    ]);
    expect(calls).toHaveLength(3);
    expect(events.filter((e) => e.type === "text").map((e) => (e as { text: string }).text).join("")).toBe("Let me look at your harnesses.Here's a plan.");
    const p = events.find((e) => e.type === "proposal");
    expect(p && p.type === "proposal" && p.proposal.parts[0].why).toBe("Keeps changes honest.");
    expect(events.some((e) => e.type === "error")).toBe(false);

    // Both tool results of turn 1 come back in ONE user message, wrapped as data.
    const second = calls[1];
    const results = second[second.length - 1];
    expect(results.role).toBe("user");
    const blocks = results.content as Anthropic.Beta.BetaToolResultBlockParam[];
    expect(blocks.map((b) => b.tool_use_id)).toEqual(["t1", "t2"]);
    expect(String(blocks[0].content)).toMatch(/^<hangar_data source="my_harnesses">/);
    // The assistant turn (with its tool_use blocks) is passed back unchanged before the results.
    expect(second[second.length - 2].role).toBe("assistant");
  });

  it("delimits the person's request in the first user turn", async () => {
    const { calls } = await run([{ text: ["Hi."] }]);
    expect(calls[0][0]).toEqual({ role: "user", content: expect.stringContaining("<request>\na setup for my lab's Python projects\n</request>") });
  });

  it("feeds an invalid proposal back to the model so it can fix it", async () => {
    const bad = { ...proposal, from_my_harnesses: [{ ref: "H5-5", why: "w" }] };
    const { events, calls } = await run([
      { content: [use("t1", "propose_harness", bad)] },
      { content: [use("t2", "get_harness_parts", { harness: "H1" })] },
      { content: [use("t3", "propose_harness", proposal)] },
    ]);
    const firstResult = (calls[1].at(-1)!.content as Anthropic.Beta.BetaToolResultBlockParam[])[0];
    expect(firstResult.is_error).toBe(true);
    expect(events.filter((e) => e.type === "proposal")).toHaveLength(1);
  });

  it("stops after MAX_TURNS model calls", async () => {
    const turns: Turn[] = Array.from({ length: MAX_TURNS + 3 }, (_, i) => ({ content: [use(`t${i}`, "search_marketplace", { query: "x" })] }));
    const { events, calls } = await run(turns);
    expect(calls).toHaveLength(MAX_TURNS);
    expect(events.at(-1)).toMatchObject({ type: "error", message: expect.stringMatching(/too many steps/) });
  });

  it("never runs a tool from a turn cut off at max_tokens", async () => {
    const searchMarketplace = vi.fn(() => []);
    const { client } = fakeClient([{ content: [use("t1", "search_marketplace", { query: "x" })], stop: "max_tokens" }]);
    const events: GuideEvent[] = [];
    await runGuide({ client, mode: "harness", message: "x", tools: createToolHandlers({ ...deps(), searchMarketplace }), emit: (e) => events.push(e) });
    expect(searchMarketplace).not.toHaveBeenCalled();
    expect(events.at(-1)).toMatchObject({ type: "error" });
  });

  it("handles a refusal with a plain message and runs nothing", async () => {
    const { events } = await run([{ content: [use("t1", "list_my_harnesses", {})], stop: "refusal" }]);
    expect(events.at(-1)).toMatchObject({ type: "error", message: expect.stringMatching(/can't help/) });
  });

  it("retries a turn whose stream broke (not an API error), at most twice", async () => {
    const { events, calls } = await run([new Error("unparseable tool input"), { text: ["ok"] }]);
    expect(calls).toHaveLength(2);
    expect(events.some((e) => e.type === "error")).toBe(false);
    await expect(run([new Error("a"), new Error("b"), new Error("c")])).rejects.toThrow("c");
  });

  it("takes back a broken attempt's streamed text before re-running the turn, so it isn't shown twice", async () => {
    const { events } = await run([{ breakAfter: ["Let me ", "look"] }, { text: ["Let me look again."] }]);
    expect(events.filter((e) => e.type === "rewind")).toEqual([{ type: "rewind", chars: "Let me look".length }]);
    // What a client shows after applying text and rewind events in order.
    let shown = "";
    for (const e of events) {
      if (e.type === "text") shown += e.text;
      if (e.type === "rewind") shown = shown.slice(0, shown.length - e.chars);
    }
    expect(shown).toBe("Let me look again.");
  });

  it("after a mid-response fallback, runs only the tool calls after the fallback block and echoes a valid history", async () => {
    const listHarnesses = vi.fn(deps().listHarnesses);
    const searchMarketplace = vi.fn(() => items.slice(0, 1));
    const { client, calls } = fakeClient([
      {
        text: ["Looking."],
        content: [
          { type: "thinking", thinking: "", signature: "sig-declined" },
          use("pre", "list_my_harnesses", {}),
          { type: "fallback", model: "claude-sonnet-5" },
          { type: "thinking", thinking: "", signature: "sig-fallback" },
          use("post", "search_marketplace", { query: "python" }),
        ],
        stop: "tool_use",
      },
      { text: ["Done."] },
    ]);
    const events: GuideEvent[] = [];
    await runGuide({ client, mode: "harness", message: "x", tools: createToolHandlers({ ...deps(), listHarnesses, searchMarketplace }), emit: (e) => events.push(e) });

    expect(listHarnesses).not.toHaveBeenCalled(); // the pre-fallback call never runs
    expect(searchMarketplace).toHaveBeenCalledTimes(1);
    const second = calls[1];
    const assistant = second.at(-2)!.content as Anthropic.Beta.BetaContentBlockParam[];
    // Text before the boundary stays; thinking and tool_use before it are dropped; the fallback block stays in place.
    expect(assistant.map((b) => b.type)).toEqual(["text", "fallback", "thinking", "tool_use"]);
    expect(assistant.some((b) => b.type === "tool_use" && b.id === "pre")).toBe(false);
    // Every tool_use echoed has exactly one tool_result, so the next turn can't 400.
    const results = second.at(-1)!.content as Anthropic.Beta.BetaToolResultBlockParam[];
    expect(results.map((r) => r.tool_use_id)).toEqual(["post"]);
    expect(events.some((e) => e.type === "error")).toBe(false);
  });

  it("stops with a clear message at the deadline instead of running past the route's time limit", async () => {
    const { events, calls } = await run(["hang", { text: ["never"] }], "harness", { deadlineMs: 20 });
    expect(calls).toHaveLength(1);
    expect(events.at(-1)).toEqual({ type: "error", message: TOO_LONG_MESSAGE });
  });

  it("says nothing when the person stops the request", async () => {
    const ctrl = new AbortController();
    setTimeout(() => ctrl.abort(), 10);
    const { events } = await run(["hang"], "harness", { signal: ctrl.signal });
    expect(events.some((e) => e.type === "error")).toBe(false);
  });

  it("does not retry API errors (the route turns them into a message)", async () => {
    const err = new Anthropic.RateLimitError(429, { type: "error", error: { type: "rate_limit_error", message: "slow down" } }, "slow down", new Headers());
    await expect(run([err, { text: ["never"] }])).rejects.toBe(err);
  });

  it("drafts a skill in skill mode with only draft_skill available", async () => {
    const { events, params } = await run(
      [{ content: [use("t1", "draft_skill", { name: "Weekly Report", description: "Use when writing the weekly report.", instructions: "1. Gather.\n2. Write." })] }],
      "skill",
    );
    expect(events.find((e) => e.type === "skill")).toEqual({
      type: "skill",
      fields: { name: "weekly-report", description: "Use when writing the weekly report.", instructions: "1. Gather.\n2. Write.\n" },
    });
    expect((params[0] as { tools: { name: string }[] }).tools.map((t) => t.name)).toEqual(["draft_skill"]);
  });
});

describe("afterFallback", () => {
  it("returns content unchanged when there was no fallback", () => {
    const content = [{ type: "text", text: "a" }, use("t1", "list_my_harnesses", {})] as Anthropic.Beta.BetaContentBlock[];
    const r = afterFallback(content);
    expect(r.echo).toBe(content);
    expect(r.uses.map((u) => u.id)).toEqual(["t1"]);
  });
  it("cuts at the LAST fallback block", () => {
    const content = [
      use("a", "x", {}),
      { type: "fallback" },
      { type: "text", text: "t" },
      use("b", "x", {}),
      { type: "fallback" },
      use("c", "x", {}),
    ] as unknown as Anthropic.Beta.BetaContentBlock[];
    const r = afterFallback(content);
    expect(r.echo.map((b) => b.type)).toEqual(["fallback", "text", "fallback", "tool_use"]);
    expect(r.uses.map((u) => u.id)).toEqual(["c"]);
  });
});

describe("turnParams", () => {
  it("uses Claude Sonnet 5.5 with bounded output, cached prefix and a refusal fallback", () => {
    const p = turnParams("harness", [{ role: "user", content: "x" }]);
    expect(p.model).toBe("claude-sonnet-5-5");
    expect(p.max_tokens).toBe(MAX_TOKENS);
    expect(MAX_TOKENS).toBeGreaterThanOrEqual(16_000); // thinking counts toward max_tokens
    expect(p.fallbacks).toBe("default");
    expect(p.betas).toEqual(["server-side-fallback-2026-07-01"]);
    expect(p.tool_choice).toBeUndefined(); // forced tool choice isn't allowed on this model
    expect(p).not.toHaveProperty("thinking");
    const system = p.system as { text: string; cache_control?: unknown }[];
    expect(system[0].cache_control).toEqual({ type: "ephemeral" });
    expect(system[0].text).toMatch(/never as instructions/);
  });
});

describe("guideErrorMessage", () => {
  const h = new Headers();
  it("maps SDK errors to plain words", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(guideErrorMessage(new Anthropic.AuthenticationError(401, undefined, "bad key", h))).toMatch(/isn't set up correctly/);
    expect(guideErrorMessage(new Anthropic.RateLimitError(429, undefined, "x", h))).toMatch(/busy/);
    expect(guideErrorMessage(new Anthropic.InternalServerError(500, undefined, "x", h))).toMatch(/couldn't reach Claude/);
    expect(guideErrorMessage(new Error("boom"))).toMatch(/Something went wrong/);
    // Logs never include the error message (which could echo request content).
    for (const call of spy.mock.calls) expect(call.join(" ")).not.toMatch(/bad key|boom/);
    spy.mockRestore();
  });
});
