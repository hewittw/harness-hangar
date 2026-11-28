import { z } from "zod";
import { KIND_LABEL, KIND_ORDER } from "./labels";
import { PART_KINDS, type PartInput, type PartKind } from "./harness";
import { HANGAR_JSON, partFingerprint } from "./install";

/**
 * What changed between the harness a folder has installed (its .claude/hangar.json) and the
 * harness as it is in Hangar now. Pure: get_harness passes in the file text Claude read.
 */

// Lenient on purpose: an older or hand-edited file still gives a useful answer.
const installedRecord = z.object({
  harness_id: z.string().optional(),
  name: z.string().optional(),
  installed_at: z.string().optional(),
  version: z.string().optional(),
  // kind:name -> fingerprint. A plain list of keys also works (no "changed" detection then).
  parts: z.union([z.record(z.string(), z.string()), z.array(z.string())]).optional(),
  files: z.array(z.string()).optional(),
});

export type InstallUpdate =
  | { readable: false; message: string }
  | {
      readable: true;
      /** False when the folder has a different harness installed. */
      same_harness: boolean;
      installed_name: string | null;
      installed_version: string | null;
      added: string[];
      removed: string[];
      changed: string[];
      /** Files the old install wrote that the new one doesn't: back them up, then remove them. */
      files_to_remove: string[];
      /** Plain-words lines to show the user. */
      summary: string[];
    };

/** The harness as it is now, and the paths its install tree writes. */
type Current = { id: string; parts: PartInput[]; files: { path: string }[] };

export function diffInstalled(installedText: string, current: Current): InstallUpdate {
  let raw: unknown;
  try {
    raw = JSON.parse(installedText);
  } catch {
    return { readable: false, message: `${HANGAR_JSON} isn't valid JSON, so this can't be treated as an update. Treat it as a new install and back up every file you replace.` };
  }
  const parsed = installedRecord.safeParse(raw);
  if (!parsed.success) {
    return { readable: false, message: `${HANGAR_JSON} doesn't look like a Hangar install record. Treat it as a new install and back up every file you replace.` };
  }
  const old = parsed.data;
  const oldParts: Record<string, string | null> = Array.isArray(old.parts)
    ? Object.fromEntries(old.parts.map((k) => [k, null]))
    : (old.parts ?? {});

  const newParts = new Map(current.parts.map((p) => [`${p.kind}:${p.name}`, partFingerprint(p)]));
  const has = (k: string) => Object.prototype.hasOwnProperty.call(oldParts, k);

  const added = [...newParts.keys()].filter((k) => !has(k));
  const removed = Object.keys(oldParts).filter((k) => !newParts.has(k));
  const changed = [...newParts.entries()].filter(([k, fp]) => has(k) && oldParts[k] !== null && oldParts[k] !== fp).map(([k]) => k);

  const newFiles = new Set(current.files.map((f) => f.path));
  const files_to_remove = (old.files ?? []).filter((f) => !newFiles.has(f) && f !== HANGAR_JSON && isSafeRelative(f));

  const same_harness = !old.harness_id || old.harness_id === current.id;
  return {
    readable: true,
    same_harness,
    installed_name: old.name ?? null,
    installed_version: old.version ?? null,
    added: added.sort(),
    removed: removed.sort(),
    changed: changed.sort(),
    files_to_remove: files_to_remove.sort(),
    summary: describeUpdate({ added, removed, changed }),
  };
}

/** Never let a hand-edited record point an update at files outside the folder. */
function isSafeRelative(path: string): boolean {
  return !path.startsWith("/") && !path.startsWith("~") && !path.split(/[\\/]/).includes("..");
}

/** "rule:ask-first" -> `rule "ask-first"`, "mcp_server:github" -> `MCP tool "github"`. */
export function describePart(key: string): string {
  const i = key.indexOf(":");
  const kind = key.slice(0, i) as PartKind;
  const name = key.slice(i + 1);
  const word = (PART_KINDS as readonly string[]).includes(kind) ? KIND_LABEL[kind].one : "part";
  return `${word} "${name}"`;
}

/** Plain-words lines for the user: "New: skill "verify"", "Removed: rule "ask-first"". */
export function describeUpdate(d: { added: string[]; removed: string[]; changed: string[] }): string[] {
  const lines = [
    ...inKindOrder(d.added).map((k) => `New: ${describePart(k)}`),
    ...inKindOrder(d.changed).map((k) => `Changed: ${describePart(k)}`),
    ...inKindOrder(d.removed).map((k) => `Removed: ${describePart(k)}`),
  ];
  return lines.length ? lines : ["Nothing changed since this folder was set up. It's already up to date."];
}

/** Rules first, like everywhere on the website; then by name. */
function inKindOrder(keys: string[]): string[] {
  const rank = (k: string) => {
    const i = KIND_ORDER.indexOf(k.slice(0, k.indexOf(":")) as PartKind);
    return i === -1 ? KIND_ORDER.length : i;
  };
  return [...keys].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

/**
 * Backstop for a missed record_install. When get_harness is given a folder's .claude/hangar.json (written last,
 * so it only exists after an install finished) for this same harness, and its version is newer than the latest
 * install Hangar recorded (or there is none), returns that version so the route can record the install then.
 * Returns null otherwise, including for unreadable files, another harness's file, or a version that isn't a date
 * or is newer than the harness itself.
 */
export function missedInstallVersion(
  installedText: string,
  h: { id: string; updated_at: string },
  latestRecorded: string | null | undefined,
): string | null {
  let raw: unknown;
  try {
    raw = JSON.parse(installedText);
  } catch {
    return null;
  }
  const parsed = installedRecord.safeParse(raw);
  if (!parsed.success || parsed.data.harness_id !== h.id || !parsed.data.version) return null;
  const v = Date.parse(parsed.data.version);
  if (!Number.isFinite(v) || v > Date.parse(h.updated_at)) return null;
  if (latestRecorded && v <= Date.parse(latestRecorded)) return null;
  return new Date(v).getTime() === Date.parse(h.updated_at) ? h.updated_at : new Date(v).toISOString();
}
