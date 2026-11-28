"use server";

import { auth } from "@clerk/nextjs/server";
import { userDb } from "@/lib/server/user-db";
import { listHarnesses } from "@/lib/server/store";
import { addPartToHarness } from "@/lib/server/parts";
import { findMarketplaceItem, getMarketplaceItem } from "@/lib/marketplace/providers";
import { MARKETPLACE_PICKS, MARKETPLACE_PICKS_DESCRIPTION, itemToPart } from "@/lib/marketplace/to-part";
import { copyCommunityHarness } from "@/lib/server/community";
import { plainSaveMessage } from "@/lib/parts";
import { markUnreviewed } from "@/lib/server/review";

/**
 * Marketplace server actions. Hearts are written with the visitor's own Clerk session (RLS on
 * marketplace_saves); adding to a harness goes through addPartToHarness (scan, rate limit, caps).
 */

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const wellFormed = (slug: unknown): slug is string => typeof slug === "string" && slug.length <= 100 && SLUG.test(slug);
/** A catalog entry or a shared (community) harness. */
const known = async (slug: unknown): Promise<boolean> => wellFormed(slug) && !!(await findMarketplaceItem(slug));

/** The signed-in user's saved slugs, newest first. Signed out: an empty list (the page uses localStorage). */
export async function getMarketplaceSaves(): Promise<string[]> {
  const { userId } = await auth();
  if (!userId) return [];
  const { db } = await userDb();
  const { data, error } = await db.from("marketplace_saves").select("item_slug").order("created_at", { ascending: false }).limit(1000);
  if (error) {
    console.error("marketplace saves: read", error);
    return [];
  }
  return data.map((r) => r.item_slug as string);
}

export type SaveResult = { ok: true } | { ok: false; message: string };

export async function setMarketplaceSave(slug: string, saved: boolean): Promise<SaveResult> {
  const { userId } = await auth();
  if (!userId) return { ok: false, message: "Sign in to keep your saves." };
  if (!(await known(slug))) return { ok: false, message: "That item isn't in the Marketplace." };
  const { db } = await userDb();
  const { error } = saved
    ? await db.from("marketplace_saves").upsert({ item_slug: slug }, { onConflict: "user_id,item_slug", ignoreDuplicates: true })
    : await db.from("marketplace_saves").delete().eq("item_slug", slug);
  if (error) {
    if (error.message.includes("SAVES_LIMIT")) return { ok: false, message: "You've saved the most items allowed. Remove a few saves first." };
    console.error("marketplace saves: write", error);
    return { ok: false, message: "Couldn't save that. Try again in a minute." };
  }
  return { ok: true };
}

/** After signing in: move hearts made while signed out (localStorage) into the account. Returns all saves. */
export async function importMarketplaceSaves(slugs: string[]): Promise<string[]> {
  const { userId } = await auth();
  if (!userId) return [];
  const candidates = [...new Set(Array.isArray(slugs) ? slugs : [])].filter(wellFormed).slice(0, 300);
  const clean = (await Promise.all(candidates.map(async (s) => ((await known(s)) ? s : null)))).filter((s): s is string => s !== null);
  if (clean.length) {
    const { db } = await userDb();
    const { error } = await db
      .from("marketplace_saves")
      .upsert(clean.map((item_slug) => ({ item_slug })), { onConflict: "user_id,item_slug", ignoreDuplicates: true });
    if (error) console.error("marketplace saves: import", error);
  }
  return getMarketplaceSaves();
}

export type HarnessChoice = { id: string; name: string };

/** The user's harnesses for the "Add to a harness" picker, or null when signed out. */
export async function listHarnessChoices(): Promise<HarnessChoice[] | null> {
  const { userId } = await auth();
  if (!userId) return null;
  const { db } = await userDb();
  try {
    const list = await listHarnesses(userId, db);
    return list.map((h) => ({ id: h.id, name: h.name }));
  } catch {
    return [];
  }
}

export type AddResult =
  /** unpublished: the harness was shared and is private again because it changed (#57). */
  | { ok: true; harnessId: string; harnessName: string; created: boolean; unpublished: boolean }
  | { ok: false; message: string; findings?: string[] };

/** Add a Marketplace item to one of your harnesses, or to "Marketplace picks" (created if missing). */
export async function addMarketplaceItem(slug: string, target: { harnessId: string } | { picks: true }): Promise<AddResult> {
  const { userId } = await auth();
  if (!userId) return { ok: false, message: "Sign in to add this to a harness." };
  const item = typeof slug === "string" ? getMarketplaceItem(slug) : undefined;
  if (!item) return { ok: false, message: "That item isn't in the Marketplace." };
  const where =
    target && "harnessId" in target && typeof target.harnessId === "string"
      ? { harnessId: target.harnessId }
      : { newName: MARKETPLACE_PICKS, description: MARKETPLACE_PICKS_DESCRIPTION };
  const r = await addPartToHarness(userId, where, itemToPart(item));
  if (!r.ok) {
    // Already there: say it about the add-on, not about part names (which the person never chose here).
    const dupe = r.message.match(/^"(.+)" already has an? /);
    if (dupe) return { ok: false, message: `"${dupe[1]}" already has ${item.name}. Pick another harness, or leave it there.` };
    return { ok: false, message: r.message, ...("findings" in r && r.findings ? { findings: r.findings } : {}) };
  }
  // No revalidatePath: My harnesses renders per request anyway, and revalidating here would refresh the current
  // URL, which is /marketplace/<slug> while the item dialog is open, and swap the feed for the item's page.
  return { ok: true, ...r.value };
}

export type CopyResult = { ok: true; harnessId: string; harnessName: string } | { ok: false; message: string };

/** "Copy to my harnesses": clone a shared harness into the signed-in user's account (scan, caps and rename apply). */
export async function copySharedHarness(slug: string): Promise<CopyResult> {
  const { userId } = await auth();
  if (!userId) return { ok: false, message: "Sign in to copy this harness." };
  if (!wellFormed(slug)) return { ok: false, message: "That harness isn't in the Marketplace." };
  try {
    const r = await copyCommunityHarness(userId, slug);
    if (!r.ok) {
      if (r.notFound) return { ok: false, message: "That harness isn't shared any more." };
      // You can't fix someone else's harness, so don't ask you to (the scan may have got stricter since it was shared).
      if (r.message.startsWith("Upload rejected: the leak scan")) {
        return { ok: false, message: "This harness doesn't pass Hangar's leak scan any more, so it wasn't copied. Nothing was saved." };
      }
      return { ok: false, message: plainSaveMessage(r.message) };
    }
    // Same as the MCP add_from_marketplace: a copy of a stranger's harness waits for the owner's review
    // ("New: review what was saved"). It also has has_outside_parts set (save_harness does that for every
    // Marketplace copy), so installs get the one-at-a-time stranger review until the review page is saved.
    await markUnreviewed(userId, r.id);
    return { ok: true, harnessId: r.id, harnessName: r.name };
  } catch (e) {
    console.error("copySharedHarness", e);
    return { ok: false, message: "Hangar hit a database error. Nothing was saved. Try again in a minute." };
  }
}
