import "server-only";
import { revalidateTag } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { admin } from "./admin";
import { hashToken, looksLikeToken } from "../tokens";
import { LIMITS, partInput, type HarnessInput, type PartInput, type PartKind, type StoredPart } from "../harness";
import { formatFindings, scanHarnessMeta, scanParts } from "../scan";
import { compose, keyOf } from "../compose";
import { checkStorageBudget, harnessesFullMessage, saveLimitMessage, secondsUntilReset } from "../limits";
import { siteUrl } from "../site";
import { underRateLimit, userStorageBytes } from "./usage";
import { harnessNameTaken, harnessNotFound, planUpdate, type UpdateHarnessInput } from "../manage";
import { COMMUNITY_TAG } from "../marketplace/community";

/**
 * Data access for trusted server code (MCP route, server actions).
 * Uses the service-role client, so EVERY query filters by userId.
 */

/** Where a harness came from. "marketplace" = copied from a community harness (#33). */
export type HarnessSource = "upload" | "compose" | "marketplace";

export type HarnessSummary = {
  id: string;
  name: string;
  description: string | null;
  source: HarnessSource;
  updated_at: string;
  counts: Record<PartKind, number>;
};

export type HarnessDetail = Omit<HarnessSummary, "counts"> & {
  parts: StoredPart[];
  /**
   * Parts of it were written by someone else (a Marketplace copy, or combined from one), and the owner hasn't
   * accepted them on the review page yet (#56). get_harness then gives the one-at-a-time stranger review.
   * Kept by the save_harness database function: Combine, the guide and re-saves never clear it.
   */
  has_outside_parts: boolean;
};

export type Result<T> = { ok: true; value: T } | { ok: false; message: string };

/** Per-user cap. 25 harnesses × 1.5 MB keeps one account well inside the free database. */
export const MAX_HARNESSES_PER_USER = 25;

/** Log the real error server-side; give callers a fixed message (no database internals). */
class StoreError extends Error {}
function fail(context: string, error: unknown): never {
  console.error(context, error);
  throw new StoreError("Hangar hit a database error. Nothing was changed. Try again in a minute.");
}

const emptyCounts = (): Record<PartKind, number> => ({ rule: 0, skill: 0, agent: 0, mcp_server: 0, permission: 0, hook: 0 });

/** Returns the Clerk user id for a valid, unrevoked token. */
export async function authenticateToken(token: string): Promise<{ userId: string; tokenId: string } | null> {
  if (!looksLikeToken(token)) return null;
  const { data, error } = await admin()
    .from("api_tokens")
    .select("id, user_id")
    .eq("token_hash", hashToken(token))
    .is("revoked_at", null)
    .maybeSingle();
  if (error) throw error; // an outage is not an invalid token; the route turns this into a 503
  if (!data) return null;
  return { userId: data.user_id, tokenId: data.id };
}

/**
 * Records when a token was last used (drives step 2 of the setup guide and the /connect list).
 * Best effort: it never throws. The MCP route runs it in after(), so it finishes after the
 * response is sent instead of being cut off when the function freezes.
 */
export async function touchToken(tokenId: string): Promise<void> {
  try {
    const { error } = await admin().from("api_tokens").update({ last_used_at: new Date().toISOString() }).eq("id", tokenId);
    if (error) console.error("touch token", error);
  } catch (e) {
    console.error("touch token", e);
  }
}

/**
 * Stamps harnesses.last_installed_at when record_install (or the missed-install backstop) records an install.
 * Get set up step 3 does not read this column: it counts harness_installs rows (src/lib/server/setup.ts), because
 * older code stamped it on every get_harness fetch. Best effort, like touchToken: it never throws.
 * Changing only this column leaves updated_at alone (see the harness_last_installed_at migration).
 */
export async function markHarnessInstalled(userId: string, harnessId: string): Promise<void> {
  try {
    const { error } = await admin()
      .from("harnesses")
      .update({ last_installed_at: new Date().toISOString() })
      .eq("user_id", userId)
      .eq("id", harnessId);
    if (error) console.error("mark harness installed", error);
  } catch (e) {
    console.error("mark harness installed", e);
  }
}

export async function saveHarness(
  userId: string,
  input: HarnessInput,
  opts: { replace?: boolean; source?: HarnessSource; composedFrom?: string[] } = {},
): Promise<Result<{ id: string; replaced: boolean; unpublished: boolean }>> {
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const p of input.parts) {
    const k = keyOf(p);
    if (seen.has(k)) dupes.add(k);
    seen.add(k);
  }
  if (dupes.size) {
    return {
      ok: false,
      message: `Two parts share the same kind and name: ${[...dupes].join(", ")}. Give each part a unique name within its kind (for rules, use a short slug of the rule), then call again. Nothing was saved.`,
    };
  }

  const bytes = Buffer.byteLength(JSON.stringify(input.parts));
  if (bytes > LIMITS.maxTotalBytes) {
    return {
      ok: false,
      message: `The harness is ${Math.round(bytes / 1000)} KB; the limit is ${LIMITS.maxTotalBytes / 1000} KB. Leave out large non-essential files (images, generated data, vendored code) and call again. Nothing was saved.`,
    };
  }

  const findings = [...scanHarnessMeta(input), ...scanParts(input.parts)];
  if (findings.length) return { ok: false, message: formatFindings(findings) };

  // Counted only once the upload is valid, so fixing scan findings doesn't burn the quota.
  if (!(await underRateLimit(userId, "save"))) return { ok: false, message: saveLimitMessage(secondsUntilReset("save")) };

  const found = await findHarness(userId, input.name);
  const existing = found?.id ?? null;
  if (!existing) {
    const { count, error: countError } = await admin()
      .from("harnesses")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId);
    if (countError) fail("count harnesses", countError);
    if ((count ?? 0) >= MAX_HARNESSES_PER_USER) {
      return {
        ok: false,
        message: harnessesFullMessage(MAX_HARNESSES_PER_USER),
      };
    }
  }
  // Fails closed: if usage can't be measured, nothing is written.
  let usedBytes = 0;
  try {
    usedBytes = await userStorageBytes(userId, existing);
  } catch (e) {
    fail("user storage bytes", e);
  }
  const budget = checkStorageBudget({ usedBytes, incomingBytes: bytes, libraryUrl: `${siteUrl()}/library` });
  if (!budget.ok) return budget;
  const { data, error } = await admin().rpc("save_harness", {
    p_user_id: userId,
    p_name: input.name,
    p_description: input.description ?? null,
    p_source: opts.source ?? "upload",
    p_composed_from: opts.composedFrom ?? [],
    p_parts: input.parts,
    p_replace: opts.replace ?? false,
  });
  if (error) {
    if (error.message.includes("HARNESS_EXISTS")) {
      return {
        ok: false,
        message: `A harness named "${input.name}" already exists. Ask the user whether to replace it (call again with replace: true) or save under a different name. Nothing was saved.`,
      };
    }
    console.error("save_harness rpc failed", error);
    return { ok: false, message: "The database rejected the save. Nothing was saved. Try again; if it keeps failing, tell the user." };
  }
  const id = data as string;
  return { ok: true, value: { id, replaced: Boolean(existing), unpublished: found?.visibility === "public" && (await becamePrivate(userId, id)) } };
}

async function findHarness(userId: string, name: string): Promise<{ id: string; visibility: string } | null> {
  const { data, error } = await admin().from("harnesses").select("id, visibility").eq("user_id", userId).eq("name", name).maybeSingle();
  if (error) fail("find harness", error);
  return data ?? null;
}

/**
 * After a save to a harness that was shared: whether the database made it private (#57: save_harness and the
 * harnesses_unpublish_on_edit trigger do that whenever its content changes). If so, the Marketplace list stops
 * showing it right away. Callers tell the user with UNPUBLISHED_NOTICE.
 */
async function becamePrivate(userId: string, id: string): Promise<boolean> {
  const { data, error } = await admin().from("harnesses").select("visibility").eq("user_id", userId).eq("id", id).maybeSingle();
  if (error) {
    console.error("check visibility", error);
    return false;
  }
  const unpublished = data?.visibility === "private";
  if (unpublished) {
    try {
      revalidateTag(COMMUNITY_TAG, { expire: 0 });
    } catch (e) {
      // Outside a request (scripts, tests) there is no cache to clear; the list's own 60-second life still applies.
      // Note: in the MCP route the reply streams, so Next has already flushed this request's revalidations by the
      // time a tool runs; there the cached list card may linger up to a minute. The harness page and its parts
      // are private at once either way (they're read fresh, through the anon RLS policies).
      console.error("revalidate community list", e instanceof Error ? e.message : e);
    }
  }
  return unpublished;
}

export async function listHarnesses(userId: string, db: SupabaseClient = admin()): Promise<HarnessSummary[]> {
  const { data, error } = await db
    .from("harnesses")
    .select("id, name, description, source, updated_at, harness_parts(kind)")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false });
  if (error) fail("list harnesses", error);
  return (data ?? []).map((h) => {
    const counts = emptyCounts();
    for (const p of (h.harness_parts as { kind: PartKind }[]) ?? []) counts[p.kind]++;
    return { id: h.id, name: h.name, description: h.description, source: h.source, updated_at: h.updated_at, counts };
  });
}

export async function getHarness(
  userId: string,
  by: { name: string } | { id: string },
  db: SupabaseClient = admin(),
): Promise<HarnessDetail | null> {
  let q = db.from("harnesses").select("id, name, description, source, updated_at, has_outside_parts").eq("user_id", userId);
  q = "id" in by ? q.eq("id", by.id) : q.eq("name", by.name);
  const { data: h, error } = await q.maybeSingle();
  if (error) fail("get harness", error);
  if (!h) return null;
  const parts = await loadParts(userId, [h.id], db);
  return { ...h, has_outside_parts: h.has_outside_parts === true, parts };
}

export async function loadParts(userId: string, harnessIds: string[], db: SupabaseClient = admin()): Promise<StoredPart[]> {
  if (!harnessIds.length) return [];
  const { data, error } = await db
    .from("harness_parts")
    .select("id, harness_id, kind, name, content, position")
    .eq("user_id", userId)
    .in("harness_id", harnessIds)
    .order("position", { ascending: true });
  if (error) fail("load parts", error);
  // Never trust stored rows blindly: re-check each one against the same schema uploads must pass,
  // so a malformed row can't reach install (paths) or compose.
  const valid: StoredPart[] = [];
  for (const row of data ?? []) {
    const parsed = partInput.safeParse({ kind: row.kind, name: row.name, content: row.content });
    if (parsed.success) valid.push({ ...parsed.data, id: row.id, harness_id: row.harness_id, position: row.position });
    else console.error("dropping invalid stored part", row.id, parsed.error.issues[0]?.message);
  }
  // Keep harness order as given.
  const rank = new Map(harnessIds.map((id, i) => [id, i]));
  return valid.sort(
    (a, b) => rank.get(a.harness_id)! - rank.get(b.harness_id)! || (a.position ?? 0) - (b.position ?? 0),
  );
}

/** Delete one of the user's harnesses by name. Its parts go with it (harness_parts FK is ON DELETE CASCADE). */
export async function deleteHarness(userId: string, name: string): Promise<Result<{ id: string }>> {
  const { data, error } = await admin().from("harnesses").delete().eq("user_id", userId).eq("name", name).select("id");
  if (error) fail("delete harness", error);
  if (!data?.length) return { ok: false, message: harnessNotFound(name) };
  return { ok: true, value: { id: data[0].id } };
}

/** Rename a harness and/or change its description. The (user_id, name) unique constraint enforces unique names. */
export async function updateHarness(
  userId: string,
  input: UpdateHarnessInput,
): Promise<Result<{ id: string; name: string; description: string | null; unpublished: boolean }>> {
  const plan = planUpdate(input);
  if (!plan.ok) return plan;
  const before = await findHarness(userId, input.name);
  const { data, error } = await admin()
    .from("harnesses")
    .update(plan.changes)
    .eq("user_id", userId)
    .eq("name", input.name)
    .select("id, name, description")
    .maybeSingle();
  if (error) {
    if (error.code === "23505" && plan.changes.name) return { ok: false, message: harnessNameTaken(plan.changes.name) };
    fail("update harness", error);
  }
  if (!data) return { ok: false, message: harnessNotFound(input.name) };
  return { ok: true, value: { ...data, unpublished: before?.visibility === "public" && (await becamePrivate(userId, data.id)) } };
}

/** Compose by ids (website) and save the result. */
export async function composeAndSave(
  userId: string,
  req: { name: string; description?: string; harnessIds: string[]; selectedPartIds: string[]; resolutions?: Record<string, string>; replace?: boolean },
): Promise<Result<{ id: string; autoIncluded: number; parts: PartInput[]; unpublished: boolean }> & { conflicts?: ReturnType<typeof conflictList> }> {
  const sourceParts = await loadParts(userId, req.harnessIds);
  const r = compose({ sourceParts, selectedPartIds: req.selectedPartIds, resolutions: req.resolutions });
  if (!r.ok) {
    if (r.unknownIds.length) return { ok: false, message: `Unknown part ids: ${r.unknownIds.join(", ")}.` };
    return { ok: false, message: describeConflicts(r.conflicts), conflicts: conflictList(r.conflicts) };
  }
  if (!r.parts.length) return { ok: false, message: "Pick at least one part." };
  const saved = await saveHarness(
    userId,
    { name: req.name, description: req.description, parts: r.parts },
    { replace: req.replace, source: "compose", composedFrom: req.harnessIds },
  );
  if (!saved.ok) return saved;
  return { ok: true, value: { id: saved.value.id, autoIncluded: r.autoIncluded.length, parts: r.parts, unpublished: saved.value.unpublished } };
}

function conflictList(conflicts: { key: string; options: { partId: string; harnessId: string }[] }[]) {
  return conflicts.map((c) => ({
    key: c.key,
    partIds: c.options.map((o) => o.partId),
    harnessIds: c.options.map((o) => o.harnessId),
  }));
}

function describeConflicts(conflicts: { key: string }[]): string {
  return `These parts exist in more than one source harness with different contents: ${conflicts
    .map((c) => c.key)
    .join(", ")}. Choose which version to keep for each.`;
}
