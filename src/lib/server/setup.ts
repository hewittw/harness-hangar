import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { admin } from "./admin";
import { setupState, type SetupState } from "../setup";

/**
 * Where the user is in the "Get set up" guide (see src/lib/setup.ts for the steps).
 * Pass the signed-in user's RLS client from pages; the default service-role client is for trusted
 * server code. Either way, every query filters by userId.
 */
export async function getSetupState(userId: string, db: SupabaseClient = admin()): Promise<SetupState> {
  const [tokens, installed, oauth] = await Promise.all([
    db.from("api_tokens").select("last_used_at").eq("user_id", userId).is("revoked_at", null),
    db
      .from("harnesses")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .not("last_installed_at", "is", null),
    // Claude Code signed in over OAuth (src/lib/server/oauth.ts touchOAuth writes these rows).
    db.from("oauth_connections").select("user_id", { count: "exact", head: true }).eq("user_id", userId),
  ]);
  if (tokens.error) console.error("setup: tokens query failed", tokens.error);
  if (installed.error) console.error("setup: installs query failed", installed.error);
  if (oauth.error) console.error("setup: oauth query failed", oauth.error);
  return setupState((tokens.data ?? []) as { last_used_at: string | null }[], installed.count ?? 0, oauth.count ?? 0);
}
