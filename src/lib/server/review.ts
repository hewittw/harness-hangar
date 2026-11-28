import "server-only";
import { admin } from "./admin";
import { loadParts, saveHarness } from "./store";
import type { PartInput } from "../harness";
import { scanHarnessMeta, scanParts } from "../scan";
import { plainFindings, plainSaveMessage, SCAN_FAILED_MESSAGE } from "../parts";
import { applyReview, findingKey, type ReviewEdits } from "../review";

/**
 * Reviewing what Claude saved (/library/<id>/review). harnesses.reviewed_at is null while a harness
 * saved over MCP waits for review. Changing only reviewed_at leaves updated_at alone (see the
 * touch_updated_at trigger), so a review alone never shows "Updated since you installed it".
 * Service-role client: every query filters by userId.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DB_ERROR = "Hangar hit a database error. Nothing was saved. Try again in a minute.";

/** After an MCP save: turn on "New: review what was saved". Best effort: it never throws. */
export async function markUnreviewed(userId: string, harnessId: string): Promise<void> {
  try {
    const { error } = await admin()
      .from("harnesses")
      .update({ reviewed_at: null })
      .eq("user_id", userId)
      .eq("id", harnessId)
      // Already null: skip, so the update is never a no-op write.
      .not("reviewed_at", "is", null);
    if (error) console.error("mark unreviewed", error);
  } catch (e) {
    console.error("mark unreviewed", e);
  }
}

/**
 * The owner saved the review page: the harness counts as reviewed, and any parts someone else wrote (#56,
 * has_outside_parts) count as checked and accepted, so get_harness stops asking about them one at a time.
 * This is the only place the flag is cleared. Changing only these columns leaves updated_at alone.
 */
async function markReviewed(userId: string, harnessId: string): Promise<boolean> {
  const { error } = await admin()
    .from("harnesses")
    .update({ reviewed_at: new Date().toISOString(), has_outside_parts: false })
    .eq("user_id", userId)
    .eq("id", harnessId);
  if (error) console.error("mark reviewed", error);
  return !error;
}

type SaveOpts = NonNullable<Parameters<typeof saveHarness>[2]>;

export type SaveReviewInput = ReviewEdits & {
  harnessId: string;
  /** The harness's updated_at when the page was opened, so a newer save is never overwritten. */
  version: string;
};

export type SaveReviewResult =
  | { ok: true; changed: boolean; removed: number; edited: number; unpublished: boolean }
  /**
   * `findings` are plain-words leak-scan lines that never repeat the flagged value, each with the
   * kind:name key of its part (null for the harness's name or description), so the page shows it inline.
   */
  | { ok: false; message: string; findings?: ReviewFinding[] };

export type ReviewFinding = { key: string | null; text: string };


export async function saveReview(userId: string, input: SaveReviewInput): Promise<SaveReviewResult> {
  if (!UUID.test(input.harnessId)) return { ok: false, message: "That harness isn't valid. Reload the page and try again." };
  try {
    const { data: row, error } = await admin()
      .from("harnesses")
      .select("id, name, description, source, composed_from, updated_at")
      .eq("user_id", userId)
      .eq("id", input.harnessId)
      .maybeSingle();
    if (error) throw error;
    if (!row) return { ok: false, message: "This harness no longer exists. Go back to My harnesses." };
    if (Date.parse(row.updated_at) !== Date.parse(input.version)) {
      return {
        ok: false,
        message: "This harness changed after you opened this page (Claude may have saved it again). Reload the page to see the latest version. Nothing was saved.",
      };
    }

    const parts: PartInput[] = (await loadParts(userId, [row.id])).map((p) => ({ kind: p.kind, name: p.name, content: p.content }) as PartInput);
    const plan = applyReview(parts, input);
    if (!plan.ok) return plan;

    let unpublished = false;
    if (plan.changed) {
      const harness = { name: row.name as string, description: (row.description as string | null) ?? undefined, parts: plan.parts };
      // saveHarness scans too; scanning here first gives findings to show in plain words.
      const findings = [...scanHarnessMeta(harness), ...scanParts(harness.parts)];
      if (findings.length) {
        return { ok: false, message: SCAN_FAILED_MESSAGE, findings: findings.map((f) => ({ key: findingKey(f), text: plainFindings([f])[0] })) };
      }
      // replace:true keeps the id but re-inserts every part and overwrites these columns: pass the current values back.
      const saved = await saveHarness(userId, harness, {
        replace: true,
        source: row.source as SaveOpts["source"],
        composedFrom: (row.composed_from as string[] | null) ?? [],
      });
      if (!saved.ok) return { ok: false, message: plainSaveMessage(saved.message) };
      unpublished = saved.value.unpublished;
    }

    if (!(await markReviewed(userId, row.id))) {
      return {
        ok: false,
        message: plan.changed
          ? "Your changes were saved, but Hangar couldn't mark this harness as reviewed. Reload the page and save again."
          : DB_ERROR,
      };
    }
    return { ok: true, changed: plan.changed, removed: plan.removed, edited: plan.edited, unpublished };
  } catch (e) {
    console.error("saveReview", e);
    return { ok: false, message: DB_ERROR };
  }
}
