import { isSlug } from "../marketplace/community";

/**
 * Whether /marketplace/h/<slug> is a shared harness, for the proxy (so a missing one gets a real 404 status).
 * Reads as the anon role through the Data API (public-read RLS), so it only ever sees shared harnesses.
 * Returns null when it can't tell (no env, timeout, outage): the caller then lets the page decide.
 */
export async function sharedHarnessExists(slug: string): Promise<boolean | null> {
  if (!isSlug(slug)) return false;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  try {
    const res = await fetch(`${url}/rest/v1/harnesses?select=slug&visibility=eq.public&slug=eq.${slug}&limit=1`, {
      headers: { apikey: key, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as unknown[];
    return Array.isArray(rows) ? rows.length > 0 : null;
  } catch {
    return null;
  }
}
