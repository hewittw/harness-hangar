import { describe, expect, it } from "vitest";
import { harnessInput } from "../harness";
import { catalogProvider } from "../marketplace/providers";
import { itemToPart } from "../marketplace/to-part";
import { plainFindings } from "../parts";
import { formatFindings, scanParts } from "../scan";
import { GUIDE_RULE_SECTION, planGuideHarness, resolveProposal, ruleName, toSkillFields, type ProposeHarnessInput } from "./proposal";
import { H1, H2, fixture, part } from "./test-fixtures";

const items = catalogProvider();
const item = (slug: string) => items.find((i) => i.slug === slug);
const mcpItem = items.find((i) => i.kind === "mcp_server")!;
const skillItem = items.find((i) => i.kind === "skill")!;

describe("resolveProposal", () => {
  const f = fixture();
  const refs = new Map([
    ["H1-1", f.h1Parts[0]],
    ["H1-3", f.h1Parts[2]],
    ["H2-1", f.h2Parts[0]],
  ]);
  const ctx = {
    partByRef: (r: string) => refs.get(r),
    harnessName: (id: string) => (id === H1 ? "Python lab" : id === H2 ? "Everyday" : undefined),
    item,
    partsOf: (id: string) => f.ownParts.filter((p) => p.harness_id === id),
  };
  const base: ProposeHarnessInput = { name: "Lab", description: "d", summary: "s", from_my_harnesses: [], marketplace: [], new_rules: [] };

  it("maps refs to the person's real parts, with names, titles and whys", () => {
    const r = resolveProposal(
      { ...base, from_my_harnesses: [{ ref: "H1-1", why: "keeps changes honest" }, { ref: "H1-3", why: "writes tests" }], marketplace: [{ slug: skillItem.slug, why: "w" }] },
      ctx,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.proposal.parts.map((p) => [p.id, p.harnessName, p.kind, p.why])).toEqual([
      [f.h1Parts[0].id, "Python lab", "rule", "keeps changes honest"],
      [f.h1Parts[2].id, "Python lab", "skill", "writes tests"],
    ]);
    expect(r.proposal.parts[0].title).toBe("Run the tests before you say a change is done.");
    expect(r.proposal.marketplace[0]).toMatchObject({ slug: skillItem.slug, name: skillItem.name, kind: "skill" });
    // H1 has one deny rule; it comes along, and the checklist says so.
    expect(r.proposal.safetyRules).toEqual({ [H1]: 1 });
  });

  it("rejects refs the model wasn't shown and slugs that aren't in the catalog", () => {
    const r = resolveProposal(
      { ...base, from_my_harnesses: [{ ref: "H9-9", why: "w" }, { ref: "H1-1", why: "w" }], marketplace: [{ slug: "not-a-real-item-xyz", why: "w" }] },
      ctx,
    );
    expect(r).toEqual({ ok: false, unknownRefs: ["H9-9"], unknownSlugs: ["not-a-real-item-xyz"] });
  });

  it("drops duplicate picks and duplicate rules", () => {
    const r = resolveProposal(
      {
        ...base,
        from_my_harnesses: [{ ref: "H1-1", why: "a" }, { ref: "H1-1", why: "b" }],
        new_rules: [{ text: "Be brief.", why: "a" }, { text: "be   brief.", why: "b" }],
      },
      ctx,
    );
    expect(r.ok && r.proposal.parts.length).toBe(1);
    expect(r.ok && r.proposal.rules.length).toBe(1);
  });
});

describe("planGuideHarness (Create it)", () => {
  const f = fixture();
  const ctx = { ownParts: f.ownParts, item };

  it("composes picked parts like the Combine page: the source harness's deny rules come along", () => {
    const r = planGuideHarness({ name: "Lab", description: "For lab work", partIds: [f.h1Parts[0].id], slugs: [], rules: [] }, ctx);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.harnessIds).toEqual([H1]);
    expect(r.harness.parts.map((p) => `${p.kind}:${p.name}`)).toEqual(["rule:tests", "permission:deny-env"]);
    expect(harnessInput.safeParse(r.harness).success).toBe(true);
  });

  it("adds Marketplace picks as the same part Marketplace 'Add to a harness' creates", () => {
    const r = planGuideHarness({ name: "Lab", partIds: [], slugs: [mcpItem.slug, skillItem.slug], rules: [] }, ctx);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.harness.parts).toEqual([itemToPart(mcpItem), itemToPart(skillItem)]);
    expect(r.harnessIds).toEqual([]);
  });

  it("adds new rules in the guide's section with unique names", () => {
    const r = planGuideHarness({ name: "Lab", rules: ["Always run the tests first.", "Always run the tests first!", "  "] }, ctx);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.harness.parts).toEqual([
      { kind: "rule", name: "guide-always-run-the-tests-first", content: { text: "Always run the tests first.", section: GUIDE_RULE_SECTION } },
      { kind: "rule", name: "guide-always-run-the-tests-first-2", content: { text: "Always run the tests first!", section: GUIDE_RULE_SECTION } },
    ]);
  });

  it("never uses a part that belongs to someone else (ids are checked against the signed-in person's parts)", () => {
    const r = planGuideHarness({ name: "Lab", partIds: [f.otherParts[0].id], slugs: [], rules: [] }, ctx);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.message).toMatch(/aren't in your harnesses/);
  });

  it("refuses slugs that aren't in the catalog and malformed ids", () => {
    expect(planGuideHarness({ name: "Lab", slugs: ["made-up-by-the-model"] }, ctx)).toMatchObject({ ok: false, message: expect.stringMatching(/Marketplace/) });
    expect(planGuideHarness({ name: "Lab", partIds: ["H1-1"] }, ctx)).toMatchObject({ ok: false, message: expect.stringMatching(/Ask the guide again/) });
    expect(planGuideHarness({ name: "Lab", slugs: ["../../etc"] }, ctx)).toMatchObject({ ok: false });
  });

  it("asks for a name and at least one pick", () => {
    expect(planGuideHarness({ name: "  ", rules: ["x"] }, ctx)).toEqual({ ok: false, message: "Give the new harness a name." });
    expect(planGuideHarness({ name: "Lab" }, ctx)).toEqual({ ok: false, message: "Pick at least one thing to include." });
    expect(planGuideHarness({ name: "x".repeat(81), rules: ["a"] }, ctx)).toEqual({ ok: false, message: "Keep the name under 80 characters." });
  });

  it("keeps the first-listed part when two picks have the same name with different contents", () => {
    const a = planGuideHarness({ name: "Lab", partIds: [f.h2Parts[0].id, f.h1Parts[3].id] }, ctx);
    expect(a.ok && a.harness.parts.find((p) => p.name === "style")?.content).toEqual({ text: "Prefer short functions." });
    const b = planGuideHarness({ name: "Lab", partIds: [f.h1Parts[3].id, f.h2Parts[0].id] }, ctx);
    expect(b.ok && b.harness.parts.find((p) => p.name === "style")?.content).toEqual({ text: "Use type hints in Python." });
  });

  it("skips a Marketplace pick when the harness already has a part in the same place", () => {
    const mine = part(H1, itemToPart(mcpItem));
    const r = planGuideHarness({ name: "Lab", partIds: [mine.id], slugs: [mcpItem.slug] }, { ownParts: [...f.ownParts, mine], item });
    expect(r.ok && r.skipped).toEqual([mcpItem.name]);
    expect(r.ok && r.harness.parts.filter((p) => p.kind === mine.kind && p.name === mine.name).length).toBe(1);
  });

  it("leaves leak checking to the scan: a secret typed into a rule is caught before saving", () => {
    const r = planGuideHarness({ name: "Lab", rules: ["Use the key ghp_abcdefghijklmnopqrstuvwxyz0123456789 for GitHub."] }, ctx);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(scanParts(r.harness.parts).length).toBeGreaterThan(0);
  });

  it("caps rule length and counts", () => {
    expect(planGuideHarness({ name: "Lab", rules: ["x".repeat(501)] }, ctx)).toMatchObject({ ok: false, message: expect.stringMatching(/under 500/) });
    expect(planGuideHarness({ name: "Lab", rules: Array.from({ length: 9 }, (_, i) => `rule ${i}`) }, ctx).ok).toBe(false);
  });
});

describe("ruleName", () => {
  it("makes a short slug and avoids clashes", () => {
    const taken = new Set(["rule:guide-be-brief"]);
    expect(ruleName("Be brief.", taken)).toBe("guide-be-brief-2");
    expect(ruleName("???", taken)).toBe("guide-rule");
  });
  it("never puts a secret or an email address from the rule text into the name", () => {
    const taken = new Set<string>();
    const token = "ghp_" + "a1B2c3D4e5F6g7H8i9J0k1L2";
    expect(ruleName(`Use pytest. Token ${token}`, taken)).toBe("guide-rule");
    expect(ruleName("Send reports to jane.doe@uni-lab.edu", taken)).toBe("guide-rule-2");
  });
  it("keeps a leak-scan finding for a guide rule free of the secret", () => {
    const token = "ghp_" + "a1B2c3D4e5F6g7H8i9J0k1L2";
    const plan = planGuideHarness({ name: "Lab", rules: [`Use pytest with token ${token}`] }, { ownParts: [], item: () => undefined });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    const findings = scanParts(plan.harness.parts);
    expect(findings.length).toBeGreaterThan(0);
    const shown = plainFindings(findings).join("\n") + formatFindings(findings);
    expect(shown).not.toContain(token);
    expect(shown.toLowerCase()).not.toContain(token.slice(4).toLowerCase());
  });
});

describe("toSkillFields", () => {
  it("normalizes the name and keeps the three fields", () => {
    const r = toSkillFields({ name: "Commit Message Style!", description: "Use when  committing.", instructions: "1. Do it.\r\n2. Done." });
    expect(r).toEqual({ ok: true, fields: { name: "commit-message-style", description: "Use when committing.", instructions: "1. Do it.\n2. Done.\n" } });
  });
  it("rejects a name that normalizes to nothing", () => {
    expect(toSkillFields({ name: "!!!", description: "Use when x.", instructions: "Do." }).ok).toBe(false);
  });
});
