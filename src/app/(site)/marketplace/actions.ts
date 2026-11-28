"use server";

import { auth } from "@clerk/nextjs/server";
import { userDb } from "@/lib/server/user-db";
import { listHarnesses } from "@/lib/server/store";
import { addPartToHarness } from "@/lib/server/parts";
import { getMarketplaceItem } from "@/lib/marketplace/providers";
import { MARKETPLACE_PICKS, MARKETPLACE_PICKS_DESCRIPTION, itemToPart } from "@/lib/marketplace/to-part";

/**
 * Marketplace server actions. Hearts are written with the visitor's own Clerk session (RLS on
 * marketplace_saves); adding to a harness goes through addPartToHarness (scan, rate limit, caps).
 */

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const known = (slug: unknown): slug is string => typeof slug === "string" && slug.length <= 100 && SLUG.test(slug) && !!getMarketplaceItem(slug);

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
  if (!known(slug)) return { ok: false, message: "That item isn't in the Marketplace." };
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
  const clean = [...new Set(Array.isArray(slugs) ? slugs : [])].filter(known).slice(0, 300);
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
  | { ok: true; harnessId: string; harnessName: string; created: boolean }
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
