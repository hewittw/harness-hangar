import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseChangelog } from "./changelog";
import { areasIn, harnessImpact, listWords } from "./harness-impact";

const release = (md: string) => parseChangelog(`## 1.0.0\n\n${md}`)[0];

describe("areasIn", () => {
  it("maps keywords to harness parts", () => {
    expect(areasIn("Added a PreToolUse hook event")).toEqual(["hooks"]);
    expect(areasIn("Added skills from MCP servers")).toEqual(["skills", "mcp"]);
    expect(areasIn("Fixed CLAUDE.md being sent twice")).toEqual(["rules"]);
    expect(areasIn("Sub-agents now inherit permission rules")).toEqual(["permissions", "subagents"]);
    expect(areasIn("Fixed the plugin cache")).toEqual(["plugins"]);
    expect(areasIn("Fixed a typo in the footer")).toEqual([]);
  });

  it("doesn't match inside other words", () => {
    expect(areasIn("Fixed hookah and skillet and remcp")).toEqual([]);
  });
});

describe("listWords", () => {
  it("joins like a sentence", () => {
    expect(listWords([])).toBe("");
    expect(listWords(["a"])).toBe("a");
    expect(listWords(["a", "b"])).toBe("a and b");
    expect(listWords(["a", "b", "c"])).toBe("a, b and c");
  });
});

describe("harnessImpact", () => {
  it("talks about new options when a release adds to a harness part", () => {
    const r = release("- Added a new hook event\n- Added skills from MCP servers\n- Fixed a hook crash\n- Fixed a typo");
    const impact = harnessImpact(r);
    expect(impact?.adds).toBe(true);
    expect(impact?.areas[0]).toBe("hooks");
    expect(impact?.areas).toEqual(["hooks", "skills", "mcp"]);
    expect(impact?.line).toBe(
      "New or better options for hooks, skills and MCP tools. If your harness uses them, the items below are worth a look.",
    );
  });

  it("uses singular words for one area", () => {
    const impact = harnessImpact(release("- Improved plugin install speed"));
    expect(impact?.line).toBe("New or better options for plugins. If your harness uses it, the items below are worth a look.");
  });

  it("says 'mostly fixes' when a release only fixes harness parts", () => {
    const impact = harnessImpact(release("- Fixed MCP servers hanging\n- Fixed a freeze"));
    expect(impact).toEqual({
      line: "Mostly fixes. If your harness uses MCP tools, it should work more smoothly after you update.",
      areas: ["mcp"],
      adds: false,
    });
  });

  it("says nothing needs to change when no harness part is mentioned", () => {
    const impact = harnessImpact(release("- Fixed a freeze\n- Improved startup time"));
    expect(impact?.areas).toEqual([]);
    expect(impact?.line).toMatch(/Nothing in your harness needs to change/);
  });

  it("counts nested bullets toward their parent", () => {
    const impact = harnessImpact(release("- Added a new settings panel\n  - Includes permission rules"));
    expect(impact?.areas).toEqual(["permissions"]);
  });

  it("returns null for an empty release", () => {
    expect(harnessImpact({ version: "1.0.0", date: null, bullets: [] })).toBeNull();
  });

  it("gives every real release a line, capped at three areas", () => {
    const real = readFileSync(path.join(import.meta.dirname, "__fixtures__", "claude-code-changelog.md"), "utf8");
    for (const r of parseChangelog(real)) {
      const impact = harnessImpact(r);
      expect(impact?.line.length, r.version).toBeGreaterThan(20);
      expect(impact?.areas.length).toBeLessThanOrEqual(3);
    }
    expect(harnessImpact(parseChangelog(real)[0])?.areas).toContain("skills");
  });
});
