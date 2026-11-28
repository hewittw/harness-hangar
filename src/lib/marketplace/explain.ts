import type { CatalogKind } from "./catalog";
import type { MarketplaceItem } from "./item";
import { envVarsOf, planPart } from "./to-part";

/** What each kind is, in one plain sentence for someone new to Claude Code. */
export const KIND_MEANING: Record<CatalogKind, string> = {
  skill: "A skill is a set of instructions (and sometimes scripts) that Claude loads when a task needs it.",
  mcp_server: "An MCP tool connects Claude to an outside app or service, like GitHub, a database or a browser.",
  agent: "A subagent is a helper Claude can hand a focused job to. It has its own instructions.",
  plugin: "A plugin bundles skills, commands, subagents or hooks so you can install them in one step.",
  hook: "A hook is a command Claude Code runs on its own at a set moment, like after every edit.",
  harness: "A harness is a whole Claude Code setup: rules, skills, tools and safety settings, ready to reuse.",
};

/**
 * "What this adds to your setup": plain sentences about what the item does for you
 * and exactly what Hangar puts in your harness if you add it.
 */
export function whatItAdds(item: MarketplaceItem): string[] {
  const plan = planPart(item);
  const lines = [KIND_MEANING[item.kind]];
  if (plan.as === "mcp_server") {
    lines.push(
      `Adding it puts an MCP tool named "${plan.part.name}" in your harness. When you install the harness into a folder, it goes in .mcp.json and Claude can use it there.`,
    );
    const vars = envVarsOf(item);
    if (vars.length) lines.push(`It needs ${vars.length === 1 ? "a value" : "values"} you set yourself: ${vars.join(", ")}. Hangar never stores the real value.`);
  } else if (plan.as === "hook" && plan.part.kind === "hook") {
    const { event, matcher } = plan.part.content;
    lines.push(
      `Adding it puts a hook in your harness. When you install the harness, it goes in .claude/settings.json and runs on the ${event} event${matcher ? ` (for ${matcher.split("|").join(", ")})` : ""}.`,
    );
  } else {
    lines.push(
      "Adding it puts a short note in your harness with the install steps and the source link. When you install the harness, the note goes in CLAUDE.md, so Claude can walk you through installing it.",
    );
  }
  return lines;
}
