/**
 * The Claude Code commands that install or save a harness, shared by My harnesses, the harness
 * page, /connect, the /welcome setup guide and the demo. Use these instead of typing the commands.
 */

export const INSTALL_PROMPT = "/mcp__hangar__install-harness";
export const SAVE_PROMPT = "/mcp__hangar__save-harness";

/**
 * The command that installs one harness: /mcp__hangar__install-harness "Web app".
 * The name is always in double quotes (so names with spaces stay one argument), and any
 * backslash or double quote inside it is escaped with a backslash. With no name, it is the
 * bare command, and Claude lists the user's harnesses to pick from.
 */
export function installCommand(name: string | null): string {
  if (!name) return INSTALL_PROMPT;
  return `${INSTALL_PROMPT} "${name.replace(/["\\]/g, (c) => `\\${c}`)}"`;
}

// Simplest first: Research papers has no MCP servers, hooks or env vars to set up.
export const SIMPLEST_FIRST = ["Research papers", "Family calendar & school", "Landing page studio", "Product engineer"];

/** The simplest harness the user has, or their first one, or null when they have none. */
export const pickTryName = (names: string[]): string | null =>
  SIMPLEST_FIRST.find((n) => names.includes(n)) ?? names[0] ?? null;
