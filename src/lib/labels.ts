import type { PartKind } from "./harness";

/**
 * Plain-word names for each kind of harness part, shared by every page that shows parts.
 * `one` and `few` are lowercase (for counts like "1 rule", "3 safety rules"); `many` is the
 * section heading. `about` is one sentence a new user can read to know what the part does.
 */
export const KIND_LABEL: Record<PartKind, { one: string; few: string; many: string; about: string }> = {
  rule: {
    one: "rule",
    few: "rules",
    many: "Rules",
    about: "Plain-language instructions Claude reads at the start of every session, like how you like to work and what to avoid.",
  },
  skill: {
    one: "skill",
    few: "skills",
    many: "Skills",
    about: "Step-by-step know-how for a specific task. Claude loads a skill only when the task calls for it.",
  },
  mcp_server: {
    one: "MCP tool",
    few: "MCP tools",
    many: "MCP tools",
    about: "Connections to outside apps and services (MCP servers), so Claude can look things up or take actions there.",
  },
  permission: {
    one: "safety rule",
    few: "safety rules",
    many: "Safety rules",
    about: "Permissions that say which commands Claude may run on its own (allow), must check with you first (ask), or can never run (deny).",
  },
  hook: {
    one: "hook",
    few: "hooks",
    many: "Hooks",
    about: "Commands that run automatically at set moments, for example a check after every file edit.",
  },
  agent: {
    one: "subagent",
    few: "subagents",
    many: "Subagents",
    about: "Helpers with their own instructions that Claude can hand a job to, like a reviewer or a researcher.",
  },
};

/** The order parts are listed in everywhere: the everyday parts first. */
export const KIND_ORDER: PartKind[] = ["rule", "skill", "mcp_server", "permission", "hook", "agent"];

/** "1 rule", "12 rules", "1 safety rule". */
export function kindCount(kind: PartKind, n: number): string {
  return `${n} ${n === 1 ? KIND_LABEL[kind].one : KIND_LABEL[kind].few}`;
}

/**
 * What's inside a harness in plain words: "12 rules · 2 skills · 1 MCP tool · 4 safety rules".
 * Kinds with no parts are left out; a harness with no parts reads "Nothing inside yet".
 */
export function partsSummary(counts: Partial<Record<PartKind, number>>): string {
  const bits = KIND_ORDER.filter((k) => (counts[k] ?? 0) > 0).map((k) => kindCount(k, counts[k]!));
  return bits.length ? bits.join(" · ") : "Nothing inside yet";
}

export const INSTALL_PROMPT = "/mcp__hangar__install-harness";
export const SAVE_PROMPT = "/mcp__hangar__save-harness";

/**
 * The Claude Code command that installs one harness: /mcp__hangar__install-harness "Web app".
 * The name is always in double quotes (so names with spaces stay one argument), and any
 * backslash or double quote inside it is escaped with a backslash.
 */
export function installCommand(name: string): string {
  return `${INSTALL_PROMPT} "${name.replace(/["\\]/g, (c) => `\\${c}`)}"`;
}
