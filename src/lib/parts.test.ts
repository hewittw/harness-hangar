import { describe, expect, it } from "vitest";
import { planPartChange, plainFindings, plainFix, plainSaveMessage, samePart, SCAN_FAILED_MESSAGE } from "./parts";
import { LIMITS, type PartInput } from "./harness";
import { formatFindings, scanPart } from "./scan";
import { checkStorageBudget, harnessesFullMessage, saveLimitMessage } from "./limits";

const skill = (name: string, body = "# Hi"): PartInput => ({ kind: "skill", name, content: { files: [{ path: "SKILL.md", content: body }] } });
const rule: PartInput = { kind: "rule", name: "r1", content: { text: "Be kind." } };

describe("samePart", () => {
  it("compares file-named kinds without case, rules exactly", () => {
    expect(samePart({ kind: "skill", name: "Deploy" }, { kind: "skill", name: "deploy" })).toBe(true);
    expect(samePart({ kind: "rule", name: "A" }, { kind: "rule", name: "a" })).toBe(false);
    expect(samePart({ kind: "skill", name: "x" }, { kind: "agent", name: "x" })).toBe(false);
  });
});

describe("planPartChange", () => {
  it("appends a new part", () => {
    const r = planPartChange([rule], skill("a"));
    expect(r).toEqual({ ok: true, parts: [rule, skill("a")], replaced: false });
  });

  it("refuses a second part with the same kind and name, in plain words", () => {
    const r = planPartChange([rule, skill("a")], skill("A"), undefined, "My skills");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toBe('"My skills" already has a skill named "a". Pick a different name, or edit that skill instead. Nothing was saved.');
  });

  it('says "an MCP tool", not "a MCP tool"', () => {
    const mcp = { kind: "mcp_server", name: "github", content: { config: { type: "http", url: "https://example.com/mcp" } } } as const;
    const r = planPartChange([mcp], { ...mcp }, undefined, "Web");
    expect(!r.ok && r.message).toBe('"Web" already has an MCP tool named "github". Pick a different name, or edit that MCP tool instead. Nothing was saved.');
  });

  it("replaces in place when editing", () => {
    const r = planPartChange([skill("a"), rule, skill("b")], skill("a", "# New"), { kind: "skill", name: "a" });
    expect(r).toEqual({ ok: true, parts: [skill("a", "# New"), rule, skill("b")], replaced: true });
  });

  it("renames during an edit by replacing the old name", () => {
    const r = planPartChange([skill("a"), rule], skill("c"), { kind: "skill", name: "a" });
    expect(r).toEqual({ ok: true, parts: [skill("c"), rule], replaced: true });
  });

  it("refuses a rename onto another existing part", () => {
    const r = planPartChange([skill("a"), skill("b")], skill("b"), { kind: "skill", name: "a" });
    expect(r.ok).toBe(false);
  });

  it("adds the part if the one being edited is gone", () => {
    const r = planPartChange([rule], skill("a"), { kind: "skill", name: "a" });
    expect(r).toEqual({ ok: true, parts: [rule, skill("a")], replaced: false });
  });

  it("respects the part cap", () => {
    const many = Array.from({ length: LIMITS.maxParts }, (_, i): PartInput => ({ kind: "rule", name: `r${i}`, content: { text: "x" } }));
    expect(planPartChange(many, skill("a")).ok).toBe(false);
  });
});

describe("plainFindings", () => {
  it("says where and what without repeating the secret", () => {
    const secret = "ghp_" + "a".repeat(36);
    const part = skill("deploy", `---\nname: deploy\n---\nUse ${secret} to push.`);
    const lines = plainFindings(scanPart(part));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^Skill "deploy", SKILL\.md line 4: this looks like a GitHub token\./);
    expect(lines.join("\n")).not.toContain(secret);
  });

  it("uses 'an' before a vowel", () => {
    const lines = plainFindings(scanPart(skill("x", "Mail someone@realcompany.com")));
    expect(lines[0]).toContain("this looks like an email address");
    expect(lines[0]).not.toContain("someone@realcompany.com");
  });
});

describe("plainFix", () => {
  it("gives a person-friendly fix for each kind of finding", () => {
    expect(plainFix({ issue: "email address" })).toBe("Remove it, or write <your-email> instead.");
    expect(plainFix({ issue: "home directory path" })).toMatch(/^Write ~ instead/);
    expect(plainFix({ issue: "GitHub token" })).toMatch(/placeholder like \$\{API_KEY\}/);
  });
});

describe("plainSaveMessage", () => {
  it("translates the common saveHarness refusals", () => {
    expect(plainSaveMessage(formatFindings([{ part: "x", where: "y", issue: "z", fix: "f" }]))).toBe(SCAN_FAILED_MESSAGE);
    expect(plainSaveMessage(harnessesFullMessage(25))).toMatch(/^You have the most harnesses allowed/);
    expect(plainSaveMessage(saveLimitMessage(600))).toBe("You've reached the limit of saves per hour. Wait 10 minutes, then try again. Nothing was saved.");
    const budget = checkStorageBudget({ usedBytes: 20_000_000, incomingBytes: 10, libraryUrl: "x" });
    expect(budget.ok).toBe(false);
    if (!budget.ok) expect(plainSaveMessage(budget.message)).toMatch(/out of storage space/);
    expect(plainSaveMessage("The harness is 1600 KB; the limit is 1500 KB.")).toMatch(/too big/);
    expect(plainSaveMessage('A harness named "x" already exists. Ask the user')).toMatch(/same moment/);
    expect(plainSaveMessage("The database rejected the save.")).toMatch(/database error/);
    expect(plainSaveMessage("Something else.")).toBe("Something else.");
  });
});
