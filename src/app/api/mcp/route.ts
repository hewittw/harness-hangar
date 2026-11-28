import { after } from "next/server";
import { createMcpHandler } from "mcp-handler";
import { completable } from "@modelcontextprotocol/server";
import { z } from "zod";
import { harnessInput } from "@/lib/harness";
// Same plain words as the website ("12 rules · 1 MCP tool · 4 safety rules"), so Claude's replies match it.
import { partsSummary } from "@/lib/labels";
import { buildInstallTree } from "@/lib/install";
import { diffInstalled, missedInstallVersion } from "@/lib/install-update";
import { installInstructions } from "@/lib/install-safety";
import { needsStrangerReview, strangerReview } from "@/lib/stranger-review";
import { UNPUBLISHED_NOTICE } from "@/lib/marketplace/community";
import { installedVersion } from "@/lib/notices";
import { installHarnessPrompt, saveHarnessPrompt } from "@/lib/prompts";
import { siteUrl } from "@/lib/site";
import { deleteHarnessInput, updateHarnessInput } from "@/lib/manage";
import {
  authenticateToken,
  composeAndSave,
  deleteHarness,
  getHarness,
  listHarnesses,
  markHarnessInstalled,
  saveHarness,
  touchToken,
  updateHarness,
} from "@/lib/server/store";
import { underRateLimit } from "@/lib/server/usage";
import { latestInstallVersion, recordInstall } from "@/lib/server/installs";
import { markUnreviewed } from "@/lib/server/review";
import { ensureSeeded } from "@/lib/server/seed";
import { rateLimitedBody, secondsUntilReset } from "@/lib/limits";
import { registerMarketplaceTools } from "@/lib/server/marketplace-mcp";
import { authChallenge, bearerToken, mcpResourceUrl, rateSubject, resolveMcpCaller, type McpCaller } from "@/lib/mcp-auth";
import { touchOAuth, verifyOAuthToken } from "@/lib/server/oauth";

export const maxDuration = 60;

type Ctx = { http?: { authInfo?: { clientId?: string } } };
type ToolResult = { content: { type: "text"; text: string }[]; isError?: boolean };

const text = (t: string): ToolResult => ({ content: [{ type: "text", text: t }] });
const fail = (t: string): ToolResult => ({ content: [{ type: "text", text: t }], isError: true });

function userOf(ctx: unknown): string {
  const id = (ctx as Ctx).http?.authInfo?.clientId;
  if (!id) throw new Error("unauthenticated"); // unreachable: the route rejects requests without a valid sign-in or token
  return id;
}

const harnessUrl = (id: string) => `${siteUrl()}/library/${id}`;
/** #57: a save that made a shared harness private again says so, and asks Claude to pass it on. */
const unpublishedLine = (unpublished: boolean, id: string) =>
  unpublished ? `\n${UNPUBLISHED_NOTICE} Tell the user this in those words. Re-share link: ${harnessUrl(id)}#share` : "";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Any unexpected error becomes a fixed, model-readable message; details stay in the server log. */
function safe<A extends unknown[]>(fn: (...args: A) => Promise<ToolResult>): (...args: A) => Promise<ToolResult> {
  return async (...args) => {
    try {
      return await fn(...args);
    } catch (e) {
      console.error("mcp tool failed", e);
      return fail("Hangar hit an internal error and nothing was changed. Try again in a minute; if it keeps failing, tell the user.");
    }
  };
}

/**
 * Built per request with the signed-in user baked in, so prompt-argument completions
 * (which get no auth context from the SDK) can suggest that user's own harness names.
 * The server is stateless per request anyway, so this costs almost nothing.
 */
const buildHandler = (userId: string) =>
  createMcpHandler(
  (server) => {
    server.registerTool(
      "save_harness",
      {
        title: "Save harness",
        description:
          "Save a Claude Code harness (rules, skills, subagents, MCP servers, permissions, hooks) to the user's harnesses in Hangar. " +
          "Use the save-harness prompt's steps first: distill instructions and memory into portable rules, strip secrets and personal details, and get the user's confirmation. " +
          "Hangar scans every upload and rejects anything with secrets, emails or home-directory paths, explaining what to fix. " +
          "If the harness being replaced was shared in the Marketplace and its content changes, Hangar makes it private again; the owner re-shares it from the website.",
        inputSchema: harnessInput.extend({
          replace: z.boolean().optional().describe("Replace an existing harness with the same name. Only after the user agrees."),
        }),
        annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
      },
      safe(async ({ replace, ...input }, ctx) => {
        const userId = userOf(ctx);
        const r = await saveHarness(userId, input, { replace });
        if (!r.ok) return fail(r.message);
        // Turns on "New: review what was saved" until the user reviews it on the website.
        await markUnreviewed(userId, r.value.id);
        return text(
          `${r.value.replaced ? "Replaced" : "Saved"} harness "${input.name}" with ${input.parts.length} parts. View it at ${harnessUrl(r.value.id)}\n` +
            `Review link: ${harnessUrl(r.value.id)}/review\n` +
            "Give the user the review link: there they can check every part that was saved, untick anything they don't want, and fix the wording of rules." +
            unpublishedLine(r.value.unpublished, r.value.id),
        );
      }),
    );

    server.registerTool(
      "list_harnesses",
      {
        title: "List harnesses",
        description: "List the user's harnesses in Hangar, newest first, with what each contains.",
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
      safe(async (ctx) => {
        await ensureSeeded(userOf(ctx));
        const list = await listHarnesses(userOf(ctx));
        if (!list.length) return text("No harnesses saved yet. Use the save-harness prompt in a project folder to save the first harness.");
        return text(
          list
            .map((h) => `- ${h.name}${h.source === "compose" ? " (combined)" : ""}: ${h.description ?? "no description"} [${partsSummary(h.counts)}]`)
            .join("\n"),
        );
      }),
    );

    server.registerTool(
      "get_harness",
      {
        title: "Get harness",
        description:
          "Get one harness by name (or id). A harness can hold rules (CLAUDE.md), memory rules, skills, MCP servers (written to .mcp.json), permissions, hooks and subagents. " +
          "view 'install' (default) returns the exact files to write into a project folder, each with its size, the env vars the user must set (for example an MCP server's API key), " +
          "and the safety steps to follow: check the folder, preview every file, back up anything it would overwrite, and print an undo command. " +
          "If the folder has .claude/hangar.json, pass its text as installed: the response then lists the parts added, changed and removed since that install. " +
          "A harness with parts another person wrote (a Marketplace copy, or one combined from it) also returns stranger_review: ask about each hook, MCP server and allow rule on its own before writing it. " +
          "It doesn't record an install: once every file is written, call record_install as a separate step. " +
          "view 'parts' lists its parts as kind:name keys, for choosing parts in compose_harness.",
        inputSchema: z.object({
          name: z.string().optional().describe("Harness name, as shown by list_harnesses."),
          id: z.string().optional().describe("Harness id: harness_id in .claude/hangar.json. Finds the harness even if it was renamed."),
          view: z.enum(["install", "parts"]).optional(),
          installed: z
            .string()
            .max(500_000)
            .optional()
            .describe("Full text of .claude/hangar.json when this folder already has one. Makes the install an update."),
        }),
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
      safe(async ({ name, id, view, installed }, ctx) => {
        await ensureSeeded(userOf(ctx));
        if (!name && !id) return fail("Pass the harness name (from list_harnesses), or its id from .claude/hangar.json.");
        const h =
          (id && UUID.test(id) ? await getHarness(userOf(ctx), { id }) : null) ?? (name ? await getHarness(userOf(ctx), { name }) : null);
        if (!h) {
          return fail(
            name
              ? `No harness named "${name}". Call list_harnesses to see the exact names.`
              : "That harness is no longer in the user's Hangar account. Call list_harnesses and ask the user which one to install.",
          );
        }
        if (view === "parts") {
          return text(
            [`Parts of "${h.name}" (use these kind:name keys in compose_harness):`, ...h.parts.map((p) => {
              const preview = p.kind === "rule" ? `: ${p.content.text}` : p.kind === "permission" ? `: ${p.content.effect} ${p.content.rule}` : "";
              return `- ${p.kind}:${p.name}${preview}`;
            })].join("\n"),
          );
        }
        // Nothing new is recorded here: this may be a preview the user declines. Claude calls record_install after writing.
        // Backstop: a hangar.json on disk for this harness, newer than any recorded install, means an earlier install
        // finished without record_install (for example a blocked write in the same batch). Record that one now.
        const userId = userOf(ctx);
        if (installed !== undefined) {
          after(async () => {
            try {
              const missed = missedInstallVersion(installed, h, await latestInstallVersion(userId, h.id));
              if (missed) await Promise.all([markHarnessInstalled(userId, h.id), recordInstall(userId, h.id, missed)]);
            } catch (e) {
              console.error("record missed install", e);
            }
          });
        }
        const stranger = needsStrangerReview(h) ? strangerReview(h.parts) : undefined;
        const tree = buildInstallTree(h, { installedAt: new Date().toISOString() });
        const update = installed === undefined ? undefined : diffInstalled(installed, { id: h.id, parts: h.parts, files: tree.files });
        return text(
          JSON.stringify(
            {
              harness: h.name,
              harness_id: h.id,
              version: h.updated_at,
              description: h.description,
              contains: tree.summary,
              envVars: tree.envVars,
              ...(update ? { update } : {}),
              ...(stranger ? { from_another_person: true, stranger_review: stranger } : {}),
              instructions: installInstructions({
                update: Boolean(update?.readable),
                ...(stranger ? { stranger: { count: stranger.items.length } } : {}),
              }),
              files: tree.files.map(({ path, size, content }) => ({ path, size, content })),
            },
            null,
            2,
          ),
        );
      }),
    );

    server.registerTool(
      "record_install",
      {
        title: "Record install",
        description:
          "Tell Hangar that a harness was installed into this folder. Call it once, only after every file from get_harness has been written successfully (.claude/hangar.json last), " +
          "as its own step: never in the same batch of tool calls as the writes. Pass the harness_id and version get_harness returned. " +
          "Don't call it for a preview, when the user stopped, or when a write failed.",
        inputSchema: z.object({
          harness_id: z.string().describe("harness_id from get_harness."),
          version: z.string().max(64).optional().describe("version from get_harness: the harness version that was written."),
        }),
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
      },
      safe(async ({ harness_id, version }, ctx) => {
        const userId = userOf(ctx);
        const h = UUID.test(harness_id) ? await getHarness(userId, { id: harness_id }) : null;
        if (!h) return fail("No harness with that harness_id in the user's Hangar account. Use the harness_id that get_harness returned.");
        // The install row drives Get set up step 3 and, with its version, "Updated since you installed it".
        // last_installed_at is kept up to date too, but nothing on the website reads it for setup any more.
        await Promise.all([markHarnessInstalled(userId, h.id), recordInstall(userId, h.id, installedVersion(version, h.updated_at))]);
        return text(`Recorded the install of "${h.name}". Its page shows it: ${harnessUrl(h.id)}`);
      }),
    );

    server.registerTool(
      "compose_harness",
      {
        title: "Combine harnesses",
        description:
          "Combine parts of the user's existing harnesses into a new harness and save it. Every deny permission from each source harness is always included. " +
          "If two sources have a part with the same kind:name but different contents, the tool returns the conflicts; ask the user which to keep and call again with prefer.",
        inputSchema: z.object({
          name: z.string().min(1).max(80).describe("Name for the new harness."),
          description: z.string().max(500).optional(),
          from: z
            .array(
              z.object({
                harness: z.string().describe("Source harness name."),
                parts: z.array(z.string()).optional().describe("kind:name keys to take (from get_harness view 'parts'). Omit to take every part."),
              }),
            )
            .min(1),
          prefer: z.record(z.string(), z.string()).optional().describe("For a conflicting kind:name key, the source harness name whose version to keep."),
          replace: z.boolean().optional(),
        }),
        annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
      },
      safe(async ({ name, description, from, prefer, replace }, ctx) => {
        const userId = userOf(ctx);
        const sources = await Promise.all(from.map((f) => getHarness(userId, { name: f.harness })));
        const missing = from.filter((_, i) => !sources[i]).map((f) => f.harness);
        if (missing.length) return fail(`No harness named ${missing.map((m) => `"${m}"`).join(", ")}. Call list_harnesses for exact names.`);

        const selected: string[] = [];
        const unknownKeys: string[] = [];
        from.forEach((f, i) => {
          const h = sources[i]!;
          if (!f.parts) return selected.push(...h.parts.map((p) => p.id));
          for (const key of f.parts) {
            const p = h.parts.find((x) => `${x.kind}:${x.name}` === key);
            if (p) selected.push(p.id);
            else unknownKeys.push(`${key} (in "${h.name}")`);
          }
        });
        if (unknownKeys.length) return fail(`Unknown parts: ${unknownKeys.join(", ")}. Call get_harness with view "parts" to see valid kind:name keys.`);

        const resolutions: Record<string, string> = {};
        for (const [key, harnessName] of Object.entries(prefer ?? {})) {
          const h = sources.find((s) => s!.name === harnessName);
          const p = h?.parts.find((x) => `${x.kind}:${x.name}` === key);
          if (p) resolutions[key] = p.id;
        }

        const nameOf = new Map(sources.map((s) => [s!.id, s!.name]));
        const r = await composeAndSave(userId, {
          name,
          description,
          harnessIds: sources.map((s) => s!.id),
          selectedPartIds: selected,
          resolutions,
          replace,
        });
        if (!r.ok) {
          if (r.conflicts?.length) {
            return fail(
              "Not saved: these parts differ between sources. Ask the user which version to keep, then call again with prefer set.\n" +
                r.conflicts.map((c) => `- ${c.key}: in ${c.harnessIds.map((id) => `"${nameOf.get(id)}"`).join(" and ")}`).join("\n"),
            );
          }
          return fail(r.message);
        }
        const auto = r.value.autoIncluded ? ` (${r.value.autoIncluded} deny rules were added automatically for safety)` : "";
        return text(
          `Saved combined harness "${name}" with ${r.value.parts.length} parts${auto}. View it at ${harnessUrl(r.value.id)}` +
            unpublishedLine(r.value.unpublished, r.value.id),
        );
      }),
    );

    server.registerTool(
      "update_harness",
      {
        title: "Update harness",
        description:
          "Rename a harness and/or change its one-line description in the user's Hangar account. Pass new_name, description, or both. " +
          "Names must be unique among the user's harnesses. Parts are not changed; to change parts, use save_harness with replace: true. " +
          "A harness shared in the Marketplace becomes private again when its name or description changes; the owner re-shares it from the website.",
        inputSchema: updateHarnessInput,
        annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      },
      safe(async (input, ctx) => {
        const r = await updateHarness(userOf(ctx), input);
        if (!r.ok) return fail(r.message);
        const changed = [
          r.value.name !== input.name ? `renamed "${input.name}" to "${r.value.name}"` : null,
          input.description !== undefined ? (r.value.description ? "updated the description" : "cleared the description") : null,
        ].filter(Boolean);
        return text(`Updated harness: ${changed.join(" and ")}. View it at ${harnessUrl(r.value.id)}` + unpublishedLine(r.value.unpublished, r.value.id));
      }),
    );

    server.registerTool(
      "delete_harness",
      {
        title: "Delete harness",
        description:
          "Permanently delete one harness and all its parts from the user's Hangar account. This cannot be undone. " +
          "Before calling, tell the user exactly which harness will be deleted and get their explicit yes in this conversation; " +
          "never delete on your own initiative (for example to make room). Harnesses combined from it keep their own copies of its parts.",
        inputSchema: deleteHarnessInput,
        annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
      },
      safe(async ({ name }, ctx) => {
        const r = await deleteHarness(userOf(ctx), name);
        if (!r.ok) return fail(r.message);
        return text(`Deleted harness "${name}" and all its parts.`);
      }),
    );

    // search_marketplace and add_from_marketplace (#33).
    registerMarketplaceTools(server, userId);

    server.registerPrompt(
      "save-harness",
      {
        title: "Save this folder's harness to Hangar",
        description: "Collect, distill and save the current project's Claude Code harness.",
        argsSchema: z.object({
          save_as: z.string().optional().describe("Name to save the harness as. Leave blank and Claude will suggest one."),
        }),
      },
      ({ save_as }) => ({ messages: [{ role: "user", content: { type: "text", text: saveHarnessPrompt(save_as) } }] }),
    );

    server.registerPrompt(
      "install-harness",
      {
        title: "Install a Hangar harness into this folder",
        description: "Set up this folder as a new Claude Code project from one of your harnesses.",
        argsSchema: z.object({
          // The SDK looks for the completer under .optional(), so completable() wraps the inner string.
          harness: completable(z.string().describe("Harness to install. Leave blank to pick from your harnesses."), async (value) => {
            await ensureSeeded(userId);
            const q = (value ?? "").toLowerCase();
            const names = (await listHarnesses(userId)).map((h) => h.name);
            return names.filter((n) => n.toLowerCase().includes(q)).slice(0, 20);
          }).optional(),
        }),
      },
      ({ harness }) => ({ messages: [{ role: "user", content: { type: "text", text: installHarnessPrompt(harness) } }] }),
    );
  },
  { serverInfo: { name: "hangar", version: "0.1.0" } },
  );

async function authed(req: Request): Promise<Response> {
  // Two ways in, same user id: a Clerk OAuth access token (Claude Code signed in through the browser)
  // or a Hangar token (hk_…). See src/lib/mcp-auth.ts.
  const token = bearerToken(req.headers.get("authorization"));
  let who: McpCaller | null = null;
  try {
    who = await resolveMcpCaller(token, mcpResourceUrl(req.url), { hangarToken: authenticateToken, oauthToken: verifyOAuthToken });
  } catch (e) {
    console.error("token check failed", e);
    return Response.json(
      { jsonrpc: "2.0", id: null, error: { code: -32603, message: "Hangar could not check who you are right now. Try again in a minute." } },
      { status: 503 },
    );
  }
  if (!who) {
    return Response.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: {
          code: -32001,
          message: `Not signed in to Hangar, or the sign-in or token has expired or was revoked. In Claude Code, type /mcp, pick hangar and choose Authenticate to sign in again. Using a token instead? Make a new one at ${siteUrl()}/connect.`,
        },
      },
      { status: 401, headers: { "WWW-Authenticate": authChallenge(req.url, !!token) } },
    );
  }
  const caller = who;
  // last_used_at (or the OAuth twin), written after the response is sent; drives the setup guide.
  after(() => (caller.kind === "token" ? touchToken(caller.tokenId) : touchOAuth(caller.userId, caller.clientId)));
  if (!(await underRateLimit(rateSubject(caller), "mcp_request"))) {
    const retryAfter = secondsUntilReset("mcp_request");
    return Response.json(rateLimitedBody(await jsonRpcId(req), retryAfter), {
      status: 429,
      headers: { "Retry-After": String(retryAfter) },
    });
  }
  (req as Request & { auth?: unknown }).auth = {
    token: token ?? "",
    clientId: caller.userId,
    scopes: [],
    extra: caller.kind === "token" ? { tokenId: caller.tokenId } : { oauthClientId: caller.clientId },
  };
  return buildHandler(caller.userId)(req);
}

/** The JSON-RPC id of a single POSTed request, so the 429 answers the call it refuses. Null otherwise. */
async function jsonRpcId(req: Request): Promise<string | number | null> {
  if (req.method !== "POST") return null;
  try {
    const id = ((await req.json()) as { id?: unknown })?.id;
    return typeof id === "string" || typeof id === "number" ? id : null;
  } catch {
    return null;
  }
}

export { authed as GET, authed as POST, authed as DELETE };
