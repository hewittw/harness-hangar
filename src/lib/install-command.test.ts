import { describe, expect, it } from "vitest";
import { INSTALL_PROMPT, SAVE_PROMPT, installCommand, pickTryName } from "./install-command";

describe("installCommand", () => {
  it("matches the MCP prompt names and always quotes the harness name", () => {
    expect(INSTALL_PROMPT).toBe("/mcp__hangar__install-harness");
    expect(SAVE_PROMPT).toBe("/mcp__hangar__save-harness");
    expect(installCommand("Research papers")).toBe('/mcp__hangar__install-harness "Research papers"');
    expect(installCommand("web")).toBe('/mcp__hangar__install-harness "web"');
  });

  it("keeps names with symbols as they are", () => {
    expect(installCommand("Family calendar & school")).toBe('/mcp__hangar__install-harness "Family calendar & school"');
  });

  it("escapes double quotes and backslashes inside the name", () => {
    expect(installCommand('My "best" setup')).toBe('/mcp__hangar__install-harness "My \\"best\\" setup"');
    expect(installCommand("a\\b")).toBe('/mcp__hangar__install-harness "a\\\\b"');
  });

  it("is the bare command when there is no name", () => {
    expect(installCommand(null)).toBe("/mcp__hangar__install-harness");
    expect(installCommand("")).toBe("/mcp__hangar__install-harness");
  });
});

describe("pickTryName", () => {
  it("prefers the simplest harness the user has", () => {
    expect(pickTryName(["Product engineer", "Research papers"])).toBe("Research papers");
    expect(pickTryName(["My setup"])).toBe("My setup");
    expect(pickTryName([])).toBeNull();
  });
});
