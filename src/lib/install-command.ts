/** Shared by /connect and the /welcome setup guide: which harness to try first and the command that installs it. */

// Simplest first: Research papers has no MCP servers, hooks or env vars to set up.
export const SIMPLEST_FIRST = ["Research papers", "Family calendar & school", "Landing page studio", "Product engineer"];

/** The simplest harness the user has, or their first one, or null for an empty library. */
export const pickTryName = (names: string[]): string | null =>
  SIMPLEST_FIRST.find((n) => names.includes(n)) ?? names[0] ?? null;

/** The Claude Code slash command that installs a harness. Names with spaces are quoted. */
export const installCmd = (name: string | null) =>
  name ? `/mcp__hangar__install-harness ${/\s/.test(name) ? `"${name}"` : name}` : "/mcp__hangar__install-harness";
