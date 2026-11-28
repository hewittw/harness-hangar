import { describe, expect, it } from "vitest";
import { applyReview, findingKey } from "./review";
import { scanParts } from "./scan";
import type { PartInput } from "./harness";

const parts: PartInput[] = [
  { kind: "rule", name: "ask-first", content: { text: "Ask before deploying.", section: "Safety" } },
  { kind: "rule", name: "plain", content: { text: "Write plain English." } },
  { kind: "permission", name: "allow npm", content: { effect: "allow", rule: "Bash(npm *)" } },
];

describe("applyReview", () => {
  it("removes unticked parts and keeps the order of the rest", () => {
    const r = applyReview(parts, { remove: ["permission:allow npm"], ruleText: {} });
    expect(r).toEqual({ ok: true, parts: [parts[0], parts[1]], changed: true, removed: 1, edited: 0 });
  });

  it("edits rule text, keeping the section, and trims it", () => {
    const r = applyReview(parts, { remove: [], ruleText: { "rule:ask-first": "  Ask before any deploy.  " } });
    expect(r.ok && r.parts[0]).toEqual({ kind: "rule", name: "ask-first", content: { text: "Ask before any deploy.", section: "Safety" } });
    expect(r.ok && r.edited).toBe(1);
  });

  it("reports no change when nothing was unticked or edited", () => {
    const r = applyReview(parts, { remove: ["skill:not-there"], ruleText: { "rule:plain": "Write plain English.", "permission:allow npm": "x" } });
    expect(r).toMatchObject({ ok: true, changed: false, removed: 0, edited: 0 });
    expect(r.ok && r.parts).toEqual(parts);
  });

  it("refuses an empty or too-long rule, and removing every part", () => {
    expect(applyReview(parts, { remove: [], ruleText: { "rule:plain": "   " } })).toMatchObject({ ok: false, message: expect.stringContaining("untick it to remove it") });
    expect(applyReview(parts, { remove: [], ruleText: { "rule:plain": "x".repeat(2001) } })).toMatchObject({ ok: false, message: expect.stringContaining("too long") });
    expect(applyReview(parts, { remove: parts.map((p) => `${p.kind}:${p.name}`), ruleText: {} })).toMatchObject({
      ok: false,
      message: expect.stringContaining("Keep at least one part"),
    });
  });
});

describe("findingKey", () => {
  it("maps a scan finding back to its part", () => {
    const [f] = scanParts([{ kind: "rule", name: "contact", content: { text: "Email me at jane.doe@acme-labs.io." } }]);
    expect(findingKey(f)).toBe("rule:contact");
    expect(findingKey({ part: "the harness" })).toBeNull();
  });
});
