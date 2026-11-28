import { describe, expect, it } from "vitest";
import { PART_KINDS } from "./harness";
import { INSTALL_PROMPT, KIND_LABEL, KIND_ORDER, SAVE_PROMPT, installCommand, kindCount, partsSummary } from "./labels";

describe("KIND_LABEL and KIND_ORDER", () => {
  it("cover every part kind exactly once", () => {
    expect([...KIND_ORDER].sort()).toEqual([...PART_KINDS].sort());
    for (const k of PART_KINDS) {
      expect(KIND_LABEL[k].one).toBeTruthy();
      expect(KIND_LABEL[k].about).toMatch(/\.$/);
    }
  });

  it("use plain words for the technical kinds", () => {
    expect(KIND_LABEL.permission.few).toBe("safety rules");
    expect(KIND_LABEL.mcp_server.few).toBe("MCP tools");
    expect(KIND_LABEL.agent.one).toBe("subagent");
  });
});

describe("kindCount", () => {
  it("uses the singular for exactly one", () => {
    expect(kindCount("rule", 1)).toBe("1 rule");
    expect(kindCount("permission", 1)).toBe("1 safety rule");
    expect(kindCount("mcp_server", 1)).toBe("1 MCP tool");
  });

  it("uses the plural for zero and for more than one", () => {
    expect(kindCount("rule", 0)).toBe("0 rules");
    expect(kindCount("skill", 2)).toBe("2 skills");
    expect(kindCount("agent", 3)).toBe("3 subagents");
    expect(kindCount("hook", 12)).toBe("12 hooks");
  });
});

describe("partsSummary", () => {
  it("lists kinds in the shared order with singular and plural words", () => {
    expect(partsSummary({ permission: 4, rule: 12, mcp_server: 1, skill: 2 })).toBe("12 rules · 2 skills · 1 MCP tool · 4 safety rules");
  });

  it("leaves out kinds with no parts", () => {
    expect(partsSummary({ rule: 1, skill: 0, agent: 0, mcp_server: 0, permission: 0, hook: 2 })).toBe("1 rule · 2 hooks");
  });

  it("says so when the harness is empty", () => {
    expect(partsSummary({})).toBe("Nothing inside yet");
    expect(partsSummary({ rule: 0 })).toBe("Nothing inside yet");
  });

  it("includes every kind when all are present", () => {
    expect(partsSummary({ rule: 1, skill: 1, agent: 1, mcp_server: 1, permission: 1, hook: 1 })).toBe(
      "1 rule · 1 skill · 1 MCP tool · 1 safety rule · 1 hook · 1 subagent",
    );
  });
});

describe("installCommand", () => {
  it("matches the MCP prompt name and always quotes the harness name", () => {
    expect(INSTALL_PROMPT).toBe("/mcp__hangar__install-harness");
    expect(SAVE_PROMPT).toBe("/mcp__hangar__save-harness");
    expect(installCommand("Web app")).toBe('/mcp__hangar__install-harness "Web app"');
    expect(installCommand("research")).toBe('/mcp__hangar__install-harness "research"');
  });

  it("keeps names with symbols as they are", () => {
    expect(installCommand("Family calendar & school")).toBe('/mcp__hangar__install-harness "Family calendar & school"');
  });

  it("escapes double quotes and backslashes inside the name", () => {
    expect(installCommand('My "best" setup')).toBe('/mcp__hangar__install-harness "My \\"best\\" setup"');
    expect(installCommand("a\\b")).toBe('/mcp__hangar__install-harness "a\\\\b"');
  });
});
