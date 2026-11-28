import { LIMITS, type PartInput, type PartKind } from "./harness";
import { isHarnessesFull } from "./limits";
import type { Finding } from "./scan";

/**
 * Pure helpers behind src/lib/server/parts.ts (adding one part to a harness from the website).
 * Every message here is written for a person on the website, not for a model.
 */

/** Kinds whose name becomes a file or folder name on install. */
const FILE_NAMED: ReadonlySet<PartKind> = new Set(["skill", "agent", "hook", "mcp_server"]);

/**
 * Whether two parts would land in the same place. File-named kinds compare without case,
 * because "Deploy" and "deploy" are the same folder on a Mac or Windows laptop.
 */
export function samePart(a: { kind: PartKind; name: string }, b: { kind: PartKind; name: string }): boolean {
  if (a.kind !== b.kind) return false;
  return FILE_NAMED.has(a.kind) ? a.name.toLowerCase() === b.name.toLowerCase() : a.name === b.name;
}

const KIND_WORD: Record<PartKind, string> = {
  rule: "rule",
  skill: "skill",
  agent: "subagent",
  mcp_server: "MCP tool",
  permission: "permission",
  hook: "hook",
};

/** "an MCP tool", "an email address", "a skill": MCP is said "em-see-pee", so it takes "an". */
const article = (word: string) => (/^([aeiou]|mcp\b)/i.test(word) ? "an" : "a");

export type PartChange =
  | { ok: true; parts: PartInput[]; replaced: boolean }
  | { ok: false; message: string };

/**
 * The harness's new part list after adding `part`, or after swapping it in for the part named by
 * `replace` (kept in the same position). Renaming during an edit is a replace with a new name.
 * If the old part is gone (deleted meanwhile), the part is added instead.
 */
export function planPartChange(
  existing: PartInput[],
  part: PartInput,
  replace?: { kind: PartKind; name: string },
  harnessName = "this harness",
): PartChange {
  const at = replace ? existing.findIndex((p) => p.kind === replace.kind && p.name === replace.name) : -1;
  const clash = existing.find((p, i) => i !== at && samePart(p, part));
  if (clash) {
    const word = KIND_WORD[part.kind];
    return {
      ok: false,
      message: `"${harnessName}" already has ${article(word)} ${word} named "${clash.name}". Pick a different name, or edit that ${word} instead. Nothing was saved.`,
    };
  }
  if (at === -1) {
    if (existing.length >= LIMITS.maxParts) {
      return { ok: false, message: `"${harnessName}" already has ${LIMITS.maxParts} parts, the most allowed. Save to another harness. Nothing was saved.` };
    }
    return { ok: true, parts: [...existing, part], replaced: false };
  }
  const parts = existing.slice();
  parts[at] = part;
  return { ok: true, parts, replaced: true };
}

/**
 * Leak-scan findings in plain words: where it is and what it looks like, never the value itself.
 * `where` from the scan reads like `files/SKILL.md line 4`; the file prefix is dropped for readability.
 */
export function plainFindings(findings: Finding[]): string[] {
  return findings.map((f) => {
    const where = f.where.replace(/^files\//, "").replace(/ \(path\)$/, " (file name)");
    const part = f.part === "the harness" ? "Harness" : f.part.charAt(0).toUpperCase() + f.part.slice(1);
    return `${part}, ${where}: this looks like ${article(f.issue)} ${f.issue}. ${plainFix(f)}`;
  });
}

/** The scan's fixes are written for a model; these say the same thing for a person. */
export function plainFix(f: Pick<Finding, "issue">): string {
  if (f.issue === "email address") return "Remove it, or write <your-email> instead.";
  if (f.issue === "home directory path") return "Write ~ instead of your home folder, or leave the path out.";
  return "Remove it. If Claude needs a key, write a placeholder like ${API_KEY} instead and keep the real key on your computer.";
}

export const SCAN_FAILED_MESSAGE =
  "The leak scan found something that looks private, so nothing was saved. Fix each item below, then save again.";

/** Turn a saveHarness refusal (written for the model) into words for the website. */
export function plainSaveMessage(message: string): string {
  const m = message.toLowerCase();
  if (m.startsWith("upload rejected: the leak scan")) return SCAN_FAILED_MESSAGE;
  if (isHarnessesFull(message) || m.includes("library is full")) {
    return "You have the most harnesses allowed. Delete one on My harnesses, or save to a harness you already have. Nothing was saved.";
  }
  if (m.startsWith("hangar limit:") && m.includes("per hour")) {
    const wait = /Wait ([^,.]+)/.exec(message)?.[1];
    return `You've reached the limit of saves per hour. ${wait ? `Wait ${wait}, then try again.` : "Try again later."} Nothing was saved.`;
  }
  if (m.includes("storage would go over")) {
    return "Your harnesses are out of storage space. Delete a harness you don't need, then try again. Nothing was saved.";
  }
  if (m.startsWith("the harness is") && m.includes("kb")) {
    return `This harness would be too big (the limit is ${LIMITS.maxTotalBytes / 1000} KB). Make the text shorter, or save to another harness. Nothing was saved.`;
  }
  if (m.includes("two parts share the same kind and name")) {
    return "This harness already has a part with that name. Pick a different name. Nothing was saved.";
  }
  if (m.includes("already exists")) {
    return "A harness with that name was created at the same moment. Try again. Nothing was saved.";
  }
  if (m.includes("database")) return "Hangar hit a database error. Nothing was saved. Try again in a minute.";
  return message;
}
