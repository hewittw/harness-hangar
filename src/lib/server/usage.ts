import "server-only";
import { admin } from "./admin";
import type { RateKind } from "../limits";

/**
 * Counts one request against a Postgres-backed fixed-window limit (hangar_rate_check).
 * Returns false when the caller is over the limit.
 *
 * Fails OPEN: if the check itself errors, the request goes through and the error is logged.
 * These limits are throttles against runaway loops, not a security boundary. Every request is
 * already token-authenticated, and the hard caps that protect the database (harness count,
 * per-harness size, per-user storage) are enforced separately and fail closed. Failing closed here
 * would turn a hiccup in a bookkeeping table into a full outage for every user.
 * The exception is a limit on a paid call (the AI guide's daily cap): pass `failClosed: true` there.
 */
export async function underRateLimit(subject: string, kind: RateKind, opts: { failClosed?: boolean } = {}): Promise<boolean> {
  try {
    const { data, error } = await admin().rpc("hangar_rate_check", { p_subject: subject, p_kind: kind });
    if (error) throw error;
    return data !== false;
  } catch (e) {
    // failClosed: for checks that guard a paid call (the AI guide), a broken counter means "no", not "unlimited".
    console.error(`rate check failed; ${opts.failClosed ? "refusing" : "allowing"} request`, kind, e);
    return !opts.failClosed;
  }
}

/** Stored bytes of the user's harness parts, optionally leaving out one harness (the one being replaced). Throws on error. */
export async function userStorageBytes(userId: string, excludeHarnessId?: string | null): Promise<number> {
  const { data, error } = await admin().rpc("user_storage_bytes", {
    p_user_id: userId,
    p_exclude_harness_id: excludeHarnessId ?? null,
  });
  if (error) throw error;
  return Number(data ?? 0);
}
