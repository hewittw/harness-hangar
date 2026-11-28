import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { admin } from "./admin";
import { latestVersions, noticeFor, type HarnessNotice } from "../notices";

/**
 * Installs (harness_installs) and the notices built on them. Writes use the service-role client and
 * filter by userId; reads take the signed-in user's RLS client from the page.
 */

/**
 * Records that a harness was fetched for install, with the version (updated_at) that was sent.
 * Best effort, like markHarnessInstalled: it never throws, and the MCP route runs it in after().
 */
export async function recordInstall(userId: string, harnessId: string, version: string): Promise<void> {
  try {
    const { error } = await admin().from("harness_installs").insert({ user_id: userId, harness_id: harnessId, harness_version: version });
    if (error) console.error("record install", error);
  } catch (e) {
    console.error("record install", e);
  }
}

/**
 * The review and update notices for the user's harnesses (or just the ones in `ids`).
 * If either read fails, it returns no notices rather than breaking the page.
 */
export async function harnessNotices(userId: string, db: SupabaseClient, ids?: string[]): Promise<Map<string, HarnessNotice>> {
  try {
    let hq = db.from("harnesses").select("id, updated_at, reviewed_at").eq("user_id", userId);
    let iq = db.from("harness_installs").select("harness_id, harness_version").eq("user_id", userId);
    if (ids) {
      hq = hq.in("id", ids);
      iq = iq.in("harness_id", ids);
    }
    const [h, i] = await Promise.all([hq, iq]);
    if (h.error || i.error) {
      console.error("harness notices", h.error ?? i.error);
      return new Map();
    }
    const latest = latestVersions(i.data ?? []);
    return new Map((h.data ?? []).map((row) => [row.id as string, noticeFor(row, latest.get(row.id))]));
  } catch (e) {
    console.error("harness notices", e);
    return new Map();
  }
}
