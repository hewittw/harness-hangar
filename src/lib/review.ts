import { ruleContent, type PartInput } from "./harness";
import type { Finding } from "./scan";

/**
 * The review page's edits (/library/<id>/review), applied to a harness's parts. Pure, so the
 * server action and the tests share it. Parts are keyed by kind:name, because part ids change
 * on every save.
 */

export type ReviewEdits = {
  /** kind:name keys of the parts the user unticked or removed. */
  remove: string[];
  /** New text for rules, by kind:name key. */
  ruleText: Record<string, string>;
};

export type ReviewPlan =
  | { ok: true; parts: PartInput[]; changed: boolean; removed: number; edited: number }
  | { ok: false; message: string };

const keyOf = (p: { kind: string; name: string }) => `${p.kind}:${p.name}`;
const MAX_RULE = ruleContent.shape.text.maxLength ?? 2000;

export function applyReview(parts: PartInput[], edits: ReviewEdits): ReviewPlan {
  const remove = new Set(edits.remove);
  const kept: PartInput[] = [];
  let edited = 0;
  for (const p of parts) {
    const key = keyOf(p);
    if (remove.has(key)) continue;
    const next = Object.prototype.hasOwnProperty.call(edits.ruleText, key) ? edits.ruleText[key] : undefined;
    if (p.kind !== "rule" || next === undefined) {
      kept.push(p);
      continue;
    }
    const text = next.trim();
    if (!text) return { ok: false, message: `The rule "${p.name}" is empty. Write the rule, or untick it to remove it. Nothing was saved.` };
    if (text.length > MAX_RULE) {
      return { ok: false, message: `The rule "${p.name}" is too long (the limit is ${MAX_RULE} characters). Make it shorter. Nothing was saved.` };
    }
    if (text !== p.content.text) edited++;
    kept.push(text === p.content.text ? p : { ...p, content: { ...p.content, text } });
  }
  if (!kept.length) {
    return { ok: false, message: "Keep at least one part. To get rid of the whole harness, delete it on its page instead. Nothing was saved." };
  }
  const removed = parts.length - kept.length;
  return { ok: true, parts: kept, changed: removed > 0 || edited > 0, removed, edited };
}

/** The kind:name key of the part a scan finding is about (the scan labels parts `kind "name"`), or null for the harness itself. */
export function findingKey(f: Pick<Finding, "part">): string | null {
  const m = /^([a-z_]+) "([\s\S]*)"$/.exec(f.part);
  return m ? `${m[1]}:${m[2]}` : null;
}
