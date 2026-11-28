import { describe, expect, it } from "vitest";
import { buildInstallTree } from "./install";
import { describePart, describeUpdate, diffInstalled, missedInstallVersion } from "./install-update";
import type { PartInput } from "./harness";

const id = "11111111-2222-3333-4444-555555555555";
const before: PartInput[] = [
  { kind: "rule", name: "ask-first", content: { text: "Ask before deploying." } },
  { kind: "rule", name: "plain", content: { text: "Write plain English." } },
  { kind: "agent", name: "reviewer", content: { content: "Review code." } },
];
const after: PartInput[] = [
  { kind: "rule", name: "plain", content: { text: "Write short, plain English." } },
  { kind: "skill", name: "verify", content: { files: [{ path: "SKILL.md", content: "# Verify" }] } },
  { kind: "mcp_server", name: "github", content: { config: { type: "http", url: "https://example.com/mcp" } } },
];

const record = (ps: PartInput[], harnessId = id) =>
  buildInstallTree({ id: harnessId, updated_at: "2026-11-20T00:00:00Z", name: "Web", parts: ps }).files.find((f) => f.path === ".claude/hangar.json")!.content;
const current = (ps: PartInput[]) => ({ id, parts: ps, files: buildInstallTree({ id, updated_at: "2026-11-27T00:00:00Z", name: "Web", parts: ps }).files });

describe("diffInstalled", () => {
  it("lists parts added, changed and removed, and files that belonged only to removed parts", () => {
    const d = diffInstalled(record(before), current(after));
    expect(d.readable).toBe(true);
    if (!d.readable) return;
    expect(d.same_harness).toBe(true);
    expect(d.installed_version).toBe("2026-11-20T00:00:00Z");
    expect(d.added).toEqual(["mcp_server:github", "skill:verify"]);
    expect(d.changed).toEqual(["rule:plain"]);
    expect(d.removed).toEqual(["agent:reviewer", "rule:ask-first"]);
    expect(d.files_to_remove).toEqual([".claude/agents/reviewer.md"]);
    expect(d.summary).toEqual(['New: skill "verify"', 'New: MCP tool "github"', 'Changed: rule "plain"', 'Removed: rule "ask-first"', 'Removed: subagent "reviewer"']);
  });

  it("says when nothing changed", () => {
    const d = diffInstalled(record(before), current(before));
    expect(d.readable && d.summary).toEqual(["Nothing changed since this folder was set up. It's already up to date."]);
  });

  it("notices a different harness", () => {
    const d = diffInstalled(record(before, "99999999-2222-3333-4444-555555555555"), current(after));
    expect(d.readable && d.same_harness).toBe(false);
  });

  it("accepts a plain list of part keys and never removes files outside the folder", () => {
    const text = JSON.stringify({ harness_id: id, parts: ["rule:plain", "agent:reviewer"], files: ["../outside.md", "/etc/hosts", "~/x", "old.md"] });
    const d = diffInstalled(text, current(after));
    if (!d.readable) throw new Error("unreadable");
    expect(d.changed).toEqual([]);
    expect(d.removed).toEqual(["agent:reviewer"]);
    expect(d.files_to_remove).toEqual(["old.md"]);
  });

  it("treats broken or foreign files as a new install", () => {
    expect(diffInstalled("{not json", current(after))).toMatchObject({ readable: false });
    expect(diffInstalled(JSON.stringify({ parts: 5 }), current(after))).toMatchObject({ readable: false });
  });
});

describe("describePart", () => {
  it("uses the website's plain words", () => {
    expect(describePart("permission:deny env")).toBe('safety rule "deny env"');
    expect(describePart("hook:a:b")).toBe('hook "a:b"');
    expect(describeUpdate({ added: [], removed: [], changed: [] })).toHaveLength(1);
  });
});

describe("missedInstallVersion (backstop for a missed record_install)", () => {
  const h = { id: "11111111-1111-1111-1111-111111111111", updated_at: "2026-11-28T10:00:00.000123+00:00" };
  const file = (o: Record<string, unknown>) => JSON.stringify({ harness_id: h.id, version: "2026-11-28T09:00:00.000Z", ...o });
  it("returns the folder's version when no install was recorded, or only older ones", () => {
    expect(missedInstallVersion(file({}), h, null)).toBe("2026-11-28T09:00:00.000Z");
    expect(missedInstallVersion(file({}), h, "2026-11-27T00:00:00Z")).toBe("2026-11-28T09:00:00.000Z");
    // The current version keeps the database's exact value (with microseconds).
    expect(missedInstallVersion(file({ version: h.updated_at }), h, null)).toBe(h.updated_at);
  });
  it("returns null when that version (or a newer one) is already recorded", () => {
    expect(missedInstallVersion(file({}), h, "2026-11-28T09:00:00Z")).toBeNull();
    expect(missedInstallVersion(file({}), h, "2026-11-28T09:30:00Z")).toBeNull();
  });
  it("returns null for another harness, a missing or bad version, a future version, or an unreadable file", () => {
    expect(missedInstallVersion(file({ harness_id: "other" }), h, null)).toBeNull();
    expect(missedInstallVersion(JSON.stringify({ version: "2026-11-28T09:00:00Z" }), h, null)).toBeNull();
    expect(missedInstallVersion(file({ version: undefined }), h, null)).toBeNull();
    expect(missedInstallVersion(file({ version: "soon" }), h, null)).toBeNull();
    expect(missedInstallVersion(file({ version: "2026-12-01T00:00:00Z" }), h, null)).toBeNull();
    expect(missedInstallVersion("{not json", h, null)).toBeNull();
  });
});
