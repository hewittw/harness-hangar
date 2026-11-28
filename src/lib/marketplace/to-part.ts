import type { PartInput } from "../harness";
import type { MarketplaceItem } from "./item";
import { kindLabel } from "./kinds";

/**
 * Turns a Marketplace item into ONE harness part, using the existing part shapes (src/lib/harness.ts),
 * so it installs through the normal install tree:
 *
 * - MCP server with a config  -> `mcp_server` part (lands in .mcp.json; secrets stay ${VAR} placeholders)
 * - Hook with a simple config -> `hook` part (lands in .claude/settings.json)
 * - Everything else (skills, plugins, subagents, full setups, hooks that need extra scripts, MCP servers
 *   that only have a command) -> a `rule` part in the section below, whose one line tells Claude the exact
 *   install commands and the source link. It lands in AGENTS.md (CLAUDE.md imports it).
 */

export const MARKETPLACE_RULE_SECTION = "Install from the Marketplace";

/** The default harness for picks when you don't choose one of yours. */
export const MARKETPLACE_PICKS = "Marketplace picks";
export const MARKETPLACE_PICKS_DESCRIPTION = "Add-ons you picked in the Hangar Marketplace.";

const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

/** A part name for file-named kinds: the slug, cut to 64 characters without a trailing dash. */
export function partName(slug: string): string {
  return slug.slice(0, 64).replace(/[-._]+$/, "") || "item";
}

/**
 * The key in .mcp.json: the slug without "mcp" words ("github-mcp" -> "github", "mcp-fetch" -> "fetch"),
 * which is what the source's own `claude mcp add` command usually calls it.
 */
export function mcpServerName(slug: string): string {
  const trimmed = slug.replace(/^mcp-/, "").replace(/-mcp(?:-server)?$/, "");
  const name = partName(trimmed || slug);
  return SAFE_NAME.test(name) ? name : partName(slug);
}

type HookContent = Extract<PartInput, { kind: "hook" }>["content"];

/**
 * A hook part's content from a catalog `hooks` block, or null when it can't be one part that works on its own:
 * more than one event or matcher group, a prompt/agent hook (Hangar stores command hooks), or a command that
 * runs a script from .claude/hooks/ that the catalog doesn't include.
 */
export function hookFromConfig(config: Record<string, unknown> | undefined): HookContent | null {
  const hooks = config?.hooks;
  if (!hooks || typeof hooks !== "object" || Array.isArray(hooks)) return null;
  const events = Object.entries(hooks as Record<string, unknown>);
  if (events.length !== 1) return null;
  const [event, groups] = events[0];
  if (!Array.isArray(groups) || groups.length !== 1) return null;
  const group = groups[0] as { matcher?: unknown; hooks?: unknown };
  if (!Array.isArray(group.hooks) || !group.hooks.length) return null;
  const out: HookContent["hooks"] = [];
  for (const h of group.hooks as { type?: unknown; command?: unknown; timeout?: unknown }[]) {
    if (h.type !== "command" || typeof h.command !== "string" || !h.command) return null;
    if (h.command.includes(".claude/hooks/")) return null;
    out.push({ type: "command", command: h.command, ...(typeof h.timeout === "number" ? { timeout: h.timeout } : {}) });
  }
  const matcher = typeof group.matcher === "string" && group.matcher ? group.matcher : undefined;
  return { event, ...(matcher ? { matcher } : {}), hooks: out };
}

const MAX_RULE = 2000;

/** "a", "b" and "c" -> "`a`, then `b`, then `c`". */
const inOrder = (cmds: string[]) => cmds.map((c) => `\`${c}\``).join(", then ");

/**
 * The rule line that tells Claude (and you) how to install the item. One line, at most 2000 characters,
 * because rules render as one bullet in AGENTS.md.
 */
export function installRuleText(item: MarketplaceItem): string {
  const what = `${kindLabel(item.kind).toLowerCase()} by ${item.author}`;
  const head = `This setup uses "${item.name}", a Claude Code ${what}, picked in the Hangar Marketplace. Source: ${item.sourceUrl}.`;
  const cmds = item.install.commands ?? [];
  let how: string;
  if (!cmds.length) {
    how = item.install.config
      ? "To install it, copy its settings from the source link into this project."
      : "To install it, follow the steps at the source link.";
  } else {
    const slash = cmds.filter((c) => c.startsWith("/")).length;
    const where =
      slash === cmds.length
        ? "type these in Claude Code"
        : slash === 0
          ? "run these in a terminal"
          : "run these (lines that start with / go in Claude Code, the rest in a terminal)";
    how = `To install it, ${where}, in order: ${inOrder(cmds)}.`;
  }
  const ask = "If it isn't installed yet, show the user these steps and ask before running anything.";
  const base = `${head} ${how} ${ask}`;
  const notes = item.install.notes?.replace(/\s+/g, " ").trim();
  const text = notes ? `${head} ${how} Note: ${notes} ${ask}` : base;
  if (text.length <= MAX_RULE) return text;
  return base.length <= MAX_RULE ? base : `${head} To install it, follow the steps at the source link. ${ask}`.slice(0, MAX_RULE);
}

/**
 * Hooks that stay install notes even though they'd fit a hook part, because installing them unseen would be wrong:
 * a PermissionRequest hook changes what Claude may do without asking (opt in knowingly), and a hook whose notes say
 * to edit it first ships sample text (it would feed someone else's reminders into your sessions).
 */
export function hookNeedsReview(item: MarketplaceItem, hook: HookContent): boolean {
  return hook.event === "PermissionRequest" || /\bedit\b[^.]*\bfirst\b/i.test(item.install.notes ?? "");
}

export type PartPlan = { part: PartInput; as: "mcp_server" | "hook" | "rule" };

export function planPart(item: MarketplaceItem): PartPlan {
  if (item.kind === "mcp_server" && item.install.config) {
    return { as: "mcp_server", part: { kind: "mcp_server", name: mcpServerName(item.slug), content: { config: item.install.config } } };
  }
  if (item.kind === "hook") {
    const hook = hookFromConfig(item.install.config);
    if (hook && !hookNeedsReview(item, hook)) return { as: "hook", part: { kind: "hook", name: partName(item.slug), content: hook } };
  }
  // No zod here: this file also runs in the browser (the detail view). The tests check every item against partInput.
  const content = { text: installRuleText(item), section: MARKETPLACE_RULE_SECTION };
  return { as: "rule", part: { kind: "rule", name: `marketplace-${item.slug}`, content } };
}

export function itemToPart(item: MarketplaceItem): PartInput {
  return planPart(item).part;
}

const PLACEHOLDER = /\$\{([A-Za-z_][A-Za-z0-9_]*)(?::-[^}]*)?\}/g;

/** The ${VAR} names an item's config needs, sorted. */
export function envVarsOf(item: MarketplaceItem): string[] {
  if (!item.install.config) return [];
  return [...new Set([...JSON.stringify(item.install.config).matchAll(PLACEHOLDER)].map((m) => m[1]))].sort();
}
