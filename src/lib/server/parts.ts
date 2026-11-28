import "server-only";
import { admin } from "./admin";
import { loadParts, saveHarness, type HarnessSource, type Result } from "./store";
import { harnessInput, partInput, type PartInput, type PartKind } from "../harness";
import { scanHarnessMeta, scanParts } from "../scan";
import { planPartChange, plainFindings, plainSaveMessage, SCAN_FAILED_MESSAGE } from "../parts";

/**
 * Add one part to a harness (or replace one) from the website: "Write a skill", Marketplace picks.
 * Built on store.ts: the write still goes through saveHarness (scan, rate limit, caps, budget).
 * Uses the service-role client, so every query filters by userId. Messages are plain words for the website.
 */

export type AddPartTarget = { harnessId: string } | { newName: string; description?: string };

export type AddPartResult =
  /** unpublished: the harness was shared and is private again because it changed (#57, UNPUBLISHED_NOTICE). */
  | Result<{ harnessId: string; harnessName: string; created: boolean; unpublished: boolean }>
  /** Leak-scan refusal: `findings` are plain-words lines that never repeat the flagged value. */
  | { ok: false; message: string; findings: string[] };

type HarnessRow = {
  id: string;
  name: string;
  description: string | null;
  source: HarnessSource;
  composed_from: string[] | null;
};

const DB_ERROR = "Hangar hit a database error. Nothing was saved. Try again in a minute.";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function findHarness(userId: string, by: { id: string } | { name: string }): Promise<HarnessRow | null> {
  let q = admin().from("harnesses").select("id, name, description, source, composed_from").eq("user_id", userId);
  q = "id" in by ? q.eq("id", by.id) : q.eq("name", by.name);
  const { data, error } = await q.maybeSingle();
  if (error) throw error;
  return (data as HarnessRow | null) ?? null;
}

export async function addPartToHarness(
  userId: string,
  target: AddPartTarget,
  part: PartInput,
  opts: { replace?: { kind: PartKind; name: string } } = {},
): Promise<AddPartResult> {
  const parsedPart = partInput.safeParse(part);
  if (!parsedPart.success) return { ok: false, message: "That part isn't valid, so nothing was saved. Check the fields and try again." };
  const newPart = parsedPart.data;

  try {
    let row: HarnessRow | null;
    if ("harnessId" in target) {
      if (!UUID.test(target.harnessId)) return { ok: false, message: "That harness isn't valid. Reload the page and try again." };
      row = await findHarness(userId, { id: target.harnessId });
      if (!row) return { ok: false, message: "That harness no longer exists. Pick another one." };
    } else {
      const name = target.newName.trim();
      const meta = harnessInput.shape.name.safeParse(name);
      if (!meta.success) return { ok: false, message: "Give the harness a name under 80 characters." };
      row = await findHarness(userId, { name });
      if (!row) {
        const description = target.description?.trim() || undefined;
        if (description && !harnessInput.shape.description.safeParse(description).success) {
          return { ok: false, message: "Keep the harness description under 500 characters." };
        }
        return await save(userId, { name, description, parts: [newPart] }, { replace: false, source: "upload", composedFrom: [] }, true);
      }
    }

    const existing = await loadParts(userId, [row.id]);
    const plan = planPartChange(existing.map(strip), newPart, opts.replace, row.name);
    if (!plan.ok) return plan;
    return await save(
      userId,
      { name: row.name, description: row.description ?? undefined, parts: plan.parts },
      // replace:true re-inserts every part and overwrites these columns, so pass the current values back in.
      { replace: true, source: row.source, composedFrom: row.composed_from ?? [] },
      false,
    );
  } catch (e) {
    console.error("addPartToHarness", e);
    return { ok: false, message: DB_ERROR };
  }
}

async function save(
  userId: string,
  input: { name: string; description?: string; parts: PartInput[] },
  opts: { replace: boolean; source: HarnessSource; composedFrom: string[] },
  created: boolean,
): Promise<AddPartResult> {
  // saveHarness runs the same scan; running it here first gives structured findings to show in plain words.
  const findings = [...scanHarnessMeta(input), ...scanParts(input.parts)];
  if (findings.length) return { ok: false, message: SCAN_FAILED_MESSAGE, findings: plainFindings(findings) };
  const r = await saveHarness(userId, input, opts);
  if (!r.ok) return { ok: false, message: plainSaveMessage(r.message) };
  return { ok: true, value: { harnessId: r.value.id, harnessName: input.name, created, unpublished: r.value.unpublished } };
}

function strip(p: PartInput): PartInput {
  return { kind: p.kind, name: p.name, content: p.content } as PartInput;
}
