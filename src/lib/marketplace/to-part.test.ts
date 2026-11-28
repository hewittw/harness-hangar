import { describe, expect, it } from "vitest";
import { partInput } from "../harness";
import { scanParts } from "../scan";
import { buildInstallTree } from "../install";
import { catalogProvider } from "./providers";
import type { MarketplaceItem } from "./item";
import {
  MARKETPLACE_RULE_SECTION,
  envVarsOf,
  hookFromConfig,
  installRuleText,
  itemToPart,
  mcpServerName,
  partName,
  planPart,
} from "./to-part";
import { whatItAdds } from "./explain";
import { coverStyle, hashString } from "./cover";
import { githubOwner, initials, monogram } from "./item";

const items = catalogProvider();
const bySlug = (slug: string) => {
  const i = items.find((x) => x.slug === slug);
  if (!i) throw new Error(`missing ${slug}`);
  return i;
};

describe("every catalog item maps to a valid, clean part", () => {
  it.each(items.map((i) => [i.slug, i] as const))("%s", (_slug, item) => {
    const part = itemToPart(item);
    const parsed = partInput.safeParse(part);
    expect(parsed.success, parsed.success ? "" : parsed.error.message).toBe(true);
    expect(scanParts([part])).toEqual([]);

    const tree = buildInstallTree({ name: "Marketplace picks", parts: [part] });
    const file = (p: string) => tree.files.find((f) => f.path === p)?.content ?? "";
    if (part.kind === "mcp_server") {
      expect(JSON.parse(file(".mcp.json")).mcpServers[part.name]).toEqual(item.install.config);
      expect(tree.envVars).toEqual(envVarsOf(item));
    } else if (part.kind === "hook") {
      const settings = JSON.parse(file(".claude/settings.json"));
      expect(settings.hooks[part.content.event]).toHaveLength(1);
      expect(settings.hooks[part.content.event][0].hooks).toEqual(part.content.hooks);
    } else {
      expect(part.kind).toBe("rule");
      const agents = file("AGENTS.md");
      expect(agents).toContain(`## ${MARKETPLACE_RULE_SECTION}`);
      expect(agents).toContain(item.sourceUrl);
      // One bullet line: the whole rule sits on a single line.
      const bullet = agents.split("\n").filter((l) => l.startsWith("- "));
      expect(bullet).toHaveLength(1);
      for (const c of item.install.commands ?? []) expect(bullet[0]).toContain(c);
      expect(file("CLAUDE.md")).toBe("@AGENTS.md\n");
    }
    expect(whatItAdds(item).length).toBeGreaterThanOrEqual(2);
  });
});

describe("kind mapping", () => {
  it("MCP servers with a config become mcp_server parts; ones with only a command become rules", () => {
    for (const i of items.filter((x) => x.kind === "mcp_server")) {
      expect(planPart(i).as, i.slug).toBe(i.install.config ? "mcp_server" : "rule");
    }
  });

  it("keeps ${VAR} placeholders in MCP configs", () => {
    const withVars = items.filter((i) => i.kind === "mcp_server" && envVarsOf(i).length);
    expect(withVars.length).toBeGreaterThan(0);
    for (const i of withVars) {
      const part = itemToPart(i);
      for (const v of envVarsOf(i)) expect(JSON.stringify(part.content)).toContain(`\${${v}`);
    }
  });

  it("simple hooks become hook parts; multi-event, prompt and script hooks become rules", () => {
    expect(planPart(bySlug("prettier-format-after-edit")).as).toBe("hook");
    expect(planPart(bySlug("notify-when-claude-needs-input-macos")).as).toBe("hook");
    expect(planPart(bySlug("direnv-reload-environment")).as).toBe("rule"); // two events
    expect(planPart(bySlug("stop-until-tasks-complete")).as).toBe("rule"); // prompt hook
    expect(planPart(bySlug("protect-sensitive-files")).as).toBe("rule"); // needs a script we don't have
    expect(planPart(bySlug("tdd-guard")).as).toBe("rule"); // plugin install
    expect(planPart(bySlug("reinject-context-after-compaction")).as).toBe("rule"); // sample text to edit first
    expect(planPart(bySlug("auto-approve-plan-mode-exit")).as).toBe("rule"); // auto-allows a permission prompt
  });

  it("an empty matcher is left out of the hook", () => {
    const part = itemToPart(bySlug("notify-when-claude-needs-input-macos"));
    expect(part.kind === "hook" && part.content.matcher).toBeFalsy();
    expect(hookFromConfig(undefined)).toBeNull();
    expect(hookFromConfig({ hooks: [] })).toBeNull();
  });

  it("skills, plugins, subagents and full setups become install-note rules", () => {
    for (const i of items.filter((x) => ["skill", "plugin", "agent", "harness"].includes(x.kind))) {
      const p = itemToPart(i);
      expect(p.kind, i.slug).toBe("rule");
      expect(p.name).toBe(`marketplace-${i.slug}`);
    }
  });

  it("names MCP servers the way their own install command does", () => {
    expect(mcpServerName("github-mcp")).toBe("github");
    expect(mcpServerName("mcp-fetch")).toBe("fetch");
    expect(mcpServerName("figma-mcp-server")).toBe("figma");
    expect(mcpServerName("mcp")).toBe("mcp");
    expect(partName("a".repeat(70))).toHaveLength(64);
    // Every catalog MCP command that names its server agrees with our name.
    let agree = 0;
    let total = 0;
    for (const i of items.filter((x) => x.kind === "mcp_server" && x.install.config)) {
      const m = (i.install.commands ?? [])[0]?.match(/^claude mcp add(?: --?[\w-]+(?: [^-\s]\S*)?)* ([A-Za-z0-9._-]+)/);
      if (!m) continue;
      total++;
      if (m[1] === mcpServerName(i.slug)) agree++;
    }
    expect(agree / total).toBeGreaterThan(0.6);
  });
});

describe("install rule text", () => {
  it("says where each command goes", () => {
    expect(installRuleText(bySlug("anthropic-docx"))).toContain("type these in Claude Code, in order: `/plugin marketplace add anthropics/skills`, then `/plugin install");
    expect(installRuleText(bySlug("vercel-react-best-practices"))).toContain("run these in a terminal, in order: `npx skills add vercel-labs/agent-skills`");
    expect(installRuleText(bySlug("claude-code-showcase"))).toContain("follow the steps at the source link");
  });

  it("stays under 2000 characters even with very long notes", () => {
    const long: MarketplaceItem = { ...bySlug("anthropic-docx"), install: { method: "plugin", commands: ["/plugin x"], notes: "n".repeat(400) } };
    const huge: MarketplaceItem = { ...long, install: { method: "plugin", commands: Array(10).fill("c".repeat(400)) } };
    expect(installRuleText(long).length).toBeLessThanOrEqual(2000);
    expect(installRuleText(huge).length).toBeLessThanOrEqual(2000);
    expect(partInput.safeParse(itemToPart(huge)).success).toBe(true);
  });
});

describe("cover art and names", () => {
  it("is deterministic per slug and differs between slugs", () => {
    expect(coverStyle("github-mcp")).toEqual(coverStyle("github-mcp"));
    expect(coverStyle("github-mcp").backgroundImage).not.toEqual(coverStyle("mcp-fetch").backgroundImage);
    expect(hashString("a")).toBe(hashString("a"));
    const s = coverStyle("x");
    expect(s.backgroundImage.split("gradient(").length - 1).toBe(s.backgroundSize.split(",").length);
    expect(s.backgroundImage).not.toMatch(/#[0-9a-f]{3,6}\b/i); // palette variables only
  });

  it("makes monograms and initials", () => {
    expect(monogram("Word documents (docx)")).toBe("WD");
    expect(monogram("Playwright")).toBe("PL");
    expect(initials("Trail of Bits")).toBe("TB");
    expect(githubOwner("https://github.com/anthropics/skills/tree/main")).toBe("anthropics");
    expect(githubOwner("https://linear.app/docs")).toBeNull();
  });
});
