"use server";

import { auth, currentUser } from "@clerk/nextjs/server";
import { revalidatePath, updateTag } from "next/cache";
import { COMMUNITY_TAG, confirmSharedChanges, reviewShare, shareHarness, unshareHarness } from "@/lib/server/community";
import { defaultPublisherName, type ShareReview } from "@/lib/marketplace/community";

/**
 * "Share to Marketplace" on a harness page. Every action checks the Clerk session and only touches the
 * signed-in user's own harness (the server functions filter by user id). The display name defaults to the
 * Clerk username, or "Anonymous"; the email address is never read here.
 */

export type ReviewState =
  | { ok: true; review: ShareReview & { name: string; description: string | null; version: string }; defaultName: string }
  | { ok: false; message: string };

export async function getShareReview(harnessId: string): Promise<ReviewState> {
  const { userId } = await auth();
  if (!userId) return { ok: false, message: "Sign in again to share this harness." };
  try {
    const [r, user] = await Promise.all([reviewShare(userId, String(harnessId)), currentUser()]);
    if (!r.ok) return r;
    return { ok: true, review: r.value, defaultName: defaultPublisherName({ username: user?.username }) };
  } catch (e) {
    console.error("getShareReview", e);
    return { ok: false, message: "Hangar hit a database error. Try again in a minute." };
  }
}

export type ShareState = { ok: true; slug: string; publisherName: string } | { ok: false; message: string; findings?: string[]; changed?: boolean };

/** version: review.version from getShareReview, so only the version the owner reviewed is shared. */
export async function shareToMarketplace(harnessId: string, displayName: string, version: string): Promise<ShareState> {
  const { userId } = await auth();
  if (!userId) return { ok: false, message: "Sign in again to share this harness." };
  try {
    const r = await shareHarness(userId, String(harnessId), displayName, version);
    if (r.ok) refresh(String(harnessId));
    return r;
  } catch (e) {
    console.error("shareToMarketplace", e);
    return { ok: false, message: "Hangar hit a database error. Nothing was shared. Try again in a minute." };
  }
}

/** The owner checked the hooks and allow rules a save added to a shared harness, and keeps them public. */
/** version: the harness's updated_at when the page showed the changes. */
export async function keepSharedChanges(harnessId: string, version: string): Promise<ShareState> {
  const { userId } = await auth();
  if (!userId) return { ok: false, message: "Sign in again to change this harness." };
  try {
    const r = await confirmSharedChanges(userId, String(harnessId), version);
    if (r.ok) revalidatePath(`/library/${String(harnessId)}`);
    return r;
  } catch (e) {
    console.error("keepSharedChanges", e);
    return { ok: false, message: "Hangar hit a database error. Nothing was changed. Try again in a minute." };
  }
}

export async function stopSharing(harnessId: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const { userId } = await auth();
  if (!userId) return { ok: false, message: "Sign in again to change this harness." };
  try {
    const r = await unshareHarness(userId, String(harnessId));
    if (!r.ok) return r;
    refresh(String(harnessId));
    return { ok: true };
  } catch (e) {
    console.error("stopSharing", e);
    return { ok: false, message: "Hangar hit a database error. Nothing was changed. Try again in a minute." };
  }
}

function refresh(harnessId: string) {
  updateTag(COMMUNITY_TAG); // the Marketplace search shows (or stops showing) it right away
  revalidatePath(`/library/${harnessId}`);
}
