import { describe, expect, it } from "vitest";
import { HANGAR_JSON, buildInstallTree, formatSize, partFingerprint } from "./install";
import type { PartInput } from "./harness";

const parts: PartInput[] = [
  { kind: "rule", name: "r1", content: { text: "Ask before deploying.", section: "Safety" } },
  { kind: "rule", name: "r2", content: { text: "Write plain English." } },
  { kind: "skill", name: "verify", content: { files: [{ path: "SKILL.md", content: "# Verify" }, { path: "scripts/run.sh", content: "echo hi" }] } },
  { kind: "agent", name: "reviewer", content: { content: "---\nname: reviewer\n---\nReview code." } },
  { kind: "mcp_server", name: "github", content: { config: { type: "http", url: "https://api.githubcopilot.com/mcp/", headers: { Authorization: "Bearer ${GITHUB_TOKEN}" } } } },
  { kind: "permission", name: "deny env", content: { effect: "deny", rule: "Read(./.env)" } },
  { kind: "permission", name: "allow npm", content: { effect: "allow", rule: "Bash(npm *)" } },
  { kind: "hook", name: "check", content: { event: "PreToolUse", matcher: "Bash", hooks: [{ type: "command", command: "bash .claude/hooks/check.sh" }], files: [{ path: "check.sh", content: "exit 0" }] } },
];

describe("buildInstallTree", () => {
  const tree = buildInstallTree({ name: "Web Class", description: "For web projects.", parts });
  const file = (p: string) => tree.files.find((f) => f.path === p)?.content;

  it("writes every part to its Claude Code location", () => {
    expect(tree.files.map((f) => f.path).sort()).toEqual([
      ".claude/agents/reviewer.md",
      ".claude/hooks/check.sh",
      ".claude/settings.json",
      ".claude/skills/verify/SKILL.md",
      ".claude/skills/verify/scripts/run.sh",
      ".mcp.json",
      "AGENTS.md",
      "CLAUDE.md",
    ]);
  });

  it("rebuilds AGENTS.md from rules grouped by section", () => {
    const md = file("AGENTS.md")!;
    expect(md).toContain("# Web Class");
    expect(md).toContain("## Safety\n\n- Ask before deploying.");
    expect(md).toContain("## Rules\n\n- Write plain English.");
    expect(file("CLAUDE.md")).toBe("@AGENTS.md\n");
  });

  it("builds settings.json with permissions and hooks", () => {
    const s = JSON.parse(file(".claude/settings.json")!);
    expect(s.permissions).toEqual({ allow: ["Bash(npm *)"], deny: ["Read(./.env)"] });
    expect(s.hooks.PreToolUse[0].matcher).toBe("Bash");
  });

  it("lists env vars the user must set", () => {
    expect(tree.envVars).toEqual(["GITHUB_TOKEN"]);
    expect(JSON.parse(file(".mcp.json")!).mcpServers.github.url).toContain("githubcopilot");
  });

  it("summarizes the contents", () => {
    expect(tree.summary).toBe("2 rules, 1 skill, 1 subagent, 1 MCP server, 2 permissions, 1 hook");
  });

  it("writes a script shared by several hooks once, and ignores ${...} inside code for env vars", () => {
    const shared = { path: "rules.mjs", content: "export const r = (part, reason) => `${part}: ${reason}`;" };
    const t = buildInstallTree({
      name: "x",
      parts: [
        { kind: "hook", name: "a", content: { event: "PreToolUse", matcher: "Bash", hooks: [{ type: "command", command: "node .claude/hooks/a.mjs" }], files: [{ path: "a.mjs", content: "import './rules.mjs'" }, shared] } },
        { kind: "hook", name: "b", content: { event: "PreToolUse", matcher: "Write", hooks: [{ type: "command", command: "node .claude/hooks/b.mjs" }], files: [{ path: "b.mjs", content: "import './rules.mjs'" }, shared] } },
      ],
    });
    expect(t.files.filter((f) => f.path === ".claude/hooks/rules.mjs")).toHaveLength(1);
    expect(t.envVars).toEqual([]);
  });
});

describe("buildInstallTree summary", () => {
  it("leaves out kinds with zero parts", () => {
    const t = buildInstallTree({ name: "x", parts: [{ kind: "rule", name: "r", content: { text: "Be kind." } }] });
    expect(t.summary).toBe("1 rule");
  });
});

describe("buildInstallTree install record", () => {
  const stored = { id: "11111111-2222-3333-4444-555555555555", updated_at: "2026-11-27T10:00:00.000Z", name: "Web Class", parts };

  it("adds .claude/hangar.json last, with the harness id, name, version and every part and file", () => {
    const t = buildInstallTree(stored, { installedAt: "2026-11-28T09:00:00.000Z" });
    const last = t.files[t.files.length - 1];
    expect(last.path).toBe(HANGAR_JSON);
    const rec = JSON.parse(last.content);
    expect(rec).toMatchObject({
      harness_id: stored.id,
      name: "Web Class",
      installed_at: "2026-11-28T09:00:00.000Z",
      version: "2026-11-27T10:00:00.000Z",
    });
    expect(Object.keys(rec.parts).sort()).toEqual(parts.map((p) => `${p.kind}:${p.name}`).sort());
    expect(Object.values(rec.parts).every((v) => /^[0-9a-f]{8}$/.test(v as string))).toBe(true);
    expect(rec.files).toContain("AGENTS.md");
    expect(rec.files).not.toContain(HANGAR_JSON);
  });

  it("defaults installed_at to the version and leaves the record out for unsaved harnesses", () => {
    const rec = JSON.parse(buildInstallTree(stored).files.find((f) => f.path === HANGAR_JSON)!.content);
    expect(rec.installed_at).toBe(stored.updated_at);
    expect(buildInstallTree({ name: "x", parts }).files.some((f) => f.path === HANGAR_JSON)).toBe(false);
  });

  it("gives every file its size", () => {
    const t = buildInstallTree(stored);
    const claude = t.files.find((f) => f.path === "CLAUDE.md")!;
    expect(claude.bytes).toBe(11);
    expect(claude.size).toBe("11 bytes");
    expect(t.files.every((f) => f.bytes === new TextEncoder().encode(f.content).length)).toBe(true);
  });
});

describe("formatSize and partFingerprint", () => {
  it("formats sizes in plain words", () => {
    expect(formatSize(1)).toBe("1 byte");
    expect(formatSize(999)).toBe("999 bytes");
    expect(formatSize(2100)).toBe("2.1 KB");
    expect(formatSize(1_400_000)).toBe("1.4 MB");
  });
  it("fingerprints content, ignoring key order", () => {
    const a = partFingerprint({ content: { text: "Be kind.", section: "Style" } } as never);
    const b = partFingerprint({ content: { section: "Style", text: "Be kind." } } as never);
    const c = partFingerprint({ content: { text: "Be brief.", section: "Style" } } as never);
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });
});
