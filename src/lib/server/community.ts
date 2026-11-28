import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { admin } from "./admin";
import { getHarness, saveHarness, type Result } from "./store";
import { underRateLimit } from "./usage";
import { partInput, type PartInput } from "../harness";
import { saveLimitMessage, secondsUntilReset } from "../limits";
import { getCatalog } from "../marketplace/catalog";
import {
  COMMUNITY_TAG,
  cleanPublisherName,
  copyName,
  countKinds,
  isSlug,
  makeSlug,
  reviewForShare,
  riskyKeys,
  type CommunityRow,
  type ShareReview,
} from "../marketplace/community";

/**
 * Community harnesses in the database.
 *
 * - Public reads (search, the /marketplace/h/<slug> page, copying) use a client with NO user token, so they run as
 *   the `anon` role and the "public harnesses read" / "public parts read" RLS policies decide what's visible:
 *   only harnesses whose owner shared them, and only public-safe columns (never the owner's id).
 * - Owner writes (share, unshare) use the service-role client and always filter by the signed-in user's id.
 * - Copies go through saveHarness: the leak scan runs again, and the harness count, size and storage caps apply.
 */

export { COMMUNITY_TAG };
/** How many shared harnesses the Marketplace search loads (newest first). */
const COMMUNITY_LIMIT = 500;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DB_ERROR = "Hangar hit a database error. Nothing was changed. Try again in a minute.";

let anonClient: SupabaseClient | undefined;
function publicDb(): SupabaseClient {
  if (!anonClient) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) throw new Error("Supabase env vars are missing (NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY).");
    anonClient = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return anonClient;
}

type PublicHarnessRow = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  publisher_name: string;
  published_at: string;
  harness_parts: { kind: string }[] | null;
};

const toRow = (h: PublicHarnessRow): CommunityRow => ({
  slug: h.slug,
  name: h.name,
  description: h.description,
  publisherName: h.publisher_name,
  publishedAt: h.published_at,
  counts: countKinds(h.harness_parts ?? []),
});

/** Every shared harness (newest first), cached for a minute. Throws on a database error, so errors are never cached. */
async function loadCommunityRows(): Promise<CommunityRow[]> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 600 });
  cacheTag(COMMUNITY_TAG);
  const { data, error } = await publicDb()
    .from("harnesses")
    .select("id, slug, name, description, publisher_name, published_at, harness_parts(kind)")
    .eq("visibility", "public")
    .order("published_at", { ascending: false })
    .limit(COMMUNITY_LIMIT);
  if (error) throw new Error(`community harnesses: ${error.message}`);
  return ((data ?? []) as PublicHarnessRow[]).filter((h) => isSlug(h.slug)).map(toRow);
}

/** The Marketplace never breaks because of community harnesses: on any error it shows the catalog alone. */
export async function listCommunityRows(): Promise<CommunityRow[]> {
  try {
    return await loadCommunityRows();
  } catch (e) {
    console.error("listCommunityRows", e);
    return [];
  }
}

export type CommunityHarness = CommunityRow & { parts: (PartInput & { id: string })[] };

/** One shared harness with all its parts, read fresh (not cached), so an unshared harness disappears at once. */
export async function getCommunityHarness(slug: string): Promise<CommunityHarness | null> {
  if (!isSlug(slug)) return null;
  const db = publicDb();
  const { data: h, error } = await db
    .from("harnesses")
    .select("id, slug, name, description, publisher_name, published_at")
    .eq("visibility", "public")
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new Error(`community harness: ${error.message}`);
  if (!h) return null;
  const { data: rows, error: partsError } = await db
    .from("harness_parts")
    .select("id, kind, name, content, position")
    .eq("harness_id", h.id)
    .order("position", { ascending: true });
  if (partsError) throw new Error(`community harness parts: ${partsError.message}`);
  // Same rule as loadParts: never trust stored rows blindly; a row that doesn't fit the schema is left out.
  const parts: CommunityHarness["parts"] = [];
  for (const row of rows ?? []) {
    const parsed = partInput.safeParse({ kind: row.kind, name: row.name, content: row.content });
    if (parsed.success) parts.push({ ...parsed.data, id: row.id });
  }
  return { ...toRow({ ...(h as Omit<PublicHarnessRow, "harness_parts">), harness_parts: parts }), parts };
}

// ---------- the owner's side ----------

export type Sharing = {
  public: boolean;
  slug: string | null;
  publisherName: string | null;
  publishedAt: string | null;
  /** The hooks and allow rules it had when shared or last re-checked (riskyKeys), or null if unknown. */
  sharedRisky: string[] | null;
};

/** Whether one of the user's harnesses is shared, and its link. `db` may be the user's own RLS client. */
export async function getSharing(userId: string, harnessId: string, db: SupabaseClient = admin()): Promise<Sharing | null> {
  if (!UUID.test(harnessId)) return null;
  const { data, error } = await db
    .from("harnesses")
    .select("visibility, slug, publisher_name, published_at, shared_risky")
    .eq("user_id", userId)
    .eq("id", harnessId)
    .maybeSingle();
  if (error) throw new Error(`sharing: ${error.message}`);
  if (!data) return null;
  return {
    public: data.visibility === "public",
    slug: data.slug,
    publisherName: data.publisher_name,
    publishedAt: data.published_at,
    sharedRisky: data.shared_risky ?? null,
  };
}

/** version: the harness's updated_at when the review was made. Share and confirm pass it back (#67). */
export type ShareReviewResult = Result<ShareReview & { name: string; description: string | null; version: string }>;

/** The harness changed between the review the owner saw and their click: nothing is shared. */
export const SHARE_CHANGED_MESSAGE = "This harness changed while you were reviewing it. Check it again.";

/** The review step: re-runs the leak scan on every part and lists what would become public. */
export async function reviewShare(userId: string, harnessId: string): Promise<ShareReviewResult> {
  const r = await loadForShare(userId, harnessId);
  return r.ok ? { ok: true, value: r.value.review } : r;
}

async function loadForShare(
  userId: string,
  harnessId: string,
): Promise<Result<{ review: ShareReview & { name: string; description: string | null; version: string }; risky: string[] }>> {
  if (!UUID.test(harnessId)) return { ok: false, message: "That harness isn't valid. Reload the page and try again." };
  const h = await getHarness(userId, { id: harnessId });
  if (!h) return { ok: false, message: "That harness no longer exists." };
  const unreadable = await unreadablePartCount(userId, h.id, h.parts.length);
  const review = reviewForShare(h);
  if (unreadable) {
    review.findings.unshift(`${unreadable} ${unreadable === 1 ? "part" : "parts"} of this harness can't be read, so Hangar can't check ${unreadable === 1 ? "it" : "them"}. Save the harness again from Claude Code, then share it.`);
  }
  return { ok: true, value: { review: { ...review, name: h.name, description: h.description, version: h.updated_at }, risky: riskyKeys(h.parts) } };
}

/** Parts stored for the harness that loadParts dropped as invalid: they'd be public without being shown or scanned. */
async function unreadablePartCount(userId: string, harnessId: string, validCount: number): Promise<number> {
  const { count, error } = await admin()
    .from("harness_parts")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("harness_id", harnessId);
  if (error) throw new Error(`count parts: ${error.message}`);
  return Math.max(0, (count ?? 0) - validCount);
}

/** changed: the harness changed since the review the owner saw (SHARE_CHANGED_MESSAGE); show the review again. */
export type ShareResult = { ok: true; slug: string; publisherName: string } | { ok: false; message: string; findings?: string[]; changed?: boolean };

const sameVersion = (a: string, b: unknown) => typeof b === "string" && Date.parse(a) === Date.parse(b);

/**
 * Share a harness in the Marketplace. Runs the review again right before writing (the harness may have changed since
 * the review was shown), so nothing that fails the leak scan ever becomes public. Keeps the link if it was shared before.
 */
export async function shareHarness(userId: string, harnessId: string, displayName: unknown, version: unknown): Promise<ShareResult> {
  const name = cleanPublisherName(displayName);
  if (!name.ok) return name;
  const loaded = await loadForShare(userId, harnessId);
  if (!loaded.ok) return loaded;
  // Share exactly what the owner reviewed: if it changed since, refuse and show the review again.
  if (!sameVersion(loaded.value.review.version, version)) return { ok: false, message: SHARE_CHANGED_MESSAGE, changed: true };
  const review = { ok: true as const, value: loaded.value.review };
  if (review.value.findings.length) {
    return { ok: false, message: "The leak scan found something that looks private, so nothing was shared. Fix each item below, then try again.", findings: review.value.findings };
  }
  if (!review.value.parts.length) return { ok: false, message: "This harness has nothing in it yet, so there's nothing to share." };
  if (!(await underRateLimit(userId, "save"))) return { ok: false, message: saveLimitMessage(secondsUntilReset("save")) };

  const current = await getSharing(userId, harnessId);
  if (!current) return { ok: false, message: "That harness no longer exists." };
  const catalogSlugs = new Set(getCatalog().map((e) => e.slug));
  for (let attempt = 0; attempt < 4; attempt++) {
    const slug = attempt === 0 && current.slug && isSlug(current.slug) ? current.slug : makeSlug(review.value.name);
    if (catalogSlugs.has(slug)) continue;
    const { data, error } = await admin()
      .from("harnesses")
      .update({ visibility: "public", slug, publisher_name: name.value, published_at: new Date().toISOString(), shared_risky: loaded.value.risky })
      .eq("user_id", userId)
      .eq("id", harnessId)
      // Only the version that was just scanned and reviewed (a save in between changes updated_at).
      .eq("updated_at", loaded.value.review.version)
      .select("slug")
      .maybeSingle();
    if (error?.code === "23505") continue; // the link is taken: try another
    if (error) {
      console.error("shareHarness", error);
      return { ok: false, message: DB_ERROR };
    }
    if (!data) return (await getSharing(userId, harnessId)) ? { ok: false, message: SHARE_CHANGED_MESSAGE, changed: true } : { ok: false, message: "That harness no longer exists." };
    return { ok: true, slug: data.slug, publisherName: name.value };
  }
  return { ok: false, message: "Couldn't make a share link. Try again." };
}

/** Stop sharing. The link is kept, so sharing again later brings back the same link. */
export async function unshareHarness(userId: string, harnessId: string): Promise<Result<null>> {
  if (!UUID.test(harnessId)) return { ok: false, message: "That harness isn't valid. Reload the page and try again." };
  const { data, error } = await admin()
    .from("harnesses")
    .update({ visibility: "private" })
    .eq("user_id", userId)
    .eq("id", harnessId)
    .select("id")
    .maybeSingle();
  if (error) {
    console.error("unshareHarness", error);
    return { ok: false, message: DB_ERROR };
  }
  if (!data) return { ok: false, message: "That harness no longer exists." };
  return { ok: true, value: null };
}

/**
 * "I've checked them": after a save added hooks or allow rules to a shared harness, the owner confirms they're fine
 * to stay public. Runs the leak scan again, then records the current hooks and allow rules as reviewed.
 */
export async function confirmSharedChanges(userId: string, harnessId: string, version: unknown): Promise<ShareResult> {
  const loaded = await loadForShare(userId, harnessId);
  if (!loaded.ok) return loaded;
  if (!sameVersion(loaded.value.review.version, version)) return { ok: false, message: SHARE_CHANGED_MESSAGE, changed: true };
  if (loaded.value.review.findings.length) {
    return { ok: false, message: "The leak scan found something that looks private. Unpublish it, or fix each item below and save again.", findings: loaded.value.review.findings };
  }
  const { data, error } = await admin()
    .from("harnesses")
    .update({ shared_risky: loaded.value.risky })
    .eq("user_id", userId)
    .eq("id", harnessId)
    .eq("visibility", "public")
    .eq("updated_at", loaded.value.review.version)
    .select("slug, publisher_name")
    .maybeSingle();
  if (error) {
    console.error("confirmSharedChanges", error);
    return { ok: false, message: DB_ERROR };
  }
  if (!data) return { ok: false, message: "That harness isn't shared any more." };
  return { ok: true, slug: data.slug, publisherName: data.publisher_name };
}

// ---------- copying ----------

export type CopyResult =
  | { ok: true; id: string; name: string; publisherName: string; source: CommunityHarness }
  | { ok: false; message: string; notFound?: boolean };

/**
 * Copy a shared harness into the user's own harnesses with source "marketplace". Renames on a name clash
 * ("Name (copy)"). saveHarness runs the leak scan on the copy and enforces the count, size and storage caps.
 * Messages are written for a model (the MCP tool); the website turns them into plain words with plainSaveMessage.
 */
export async function copyCommunityHarness(userId: string, slug: string, opts: { name?: string } = {}): Promise<CopyResult> {
  const source = await getCommunityHarness(slug);
  if (!source) return { ok: false, notFound: true, message: `No shared harness "${slug}" in the Marketplace. It may have been unshared.` };
  if (!source.parts.length) return { ok: false, message: "That shared harness has nothing in it, so there's nothing to copy." };
  const { data: mine, error } = await admin().from("harnesses").select("name").eq("user_id", userId);
  if (error) {
    console.error("copyCommunityHarness: names", error);
    return { ok: false, message: DB_ERROR };
  }
  const name = copyName(opts.name?.trim() || source.name, (mine ?? []).map((h) => h.name as string));
  const parts = source.parts.map(({ kind, name: n, content }) => ({ kind, name: n, content }) as PartInput);
  const saved = await saveHarness(userId, { name, description: source.description ?? undefined, parts }, { source: "marketplace" });
  if (!saved.ok) return saved;
  return { ok: true, id: saved.value.id, name, publisherName: source.publisherName, source };
}
