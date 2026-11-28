import { z } from "zod";
import { compose, keyOf } from "../compose";
import { harnessInput, type HarnessInput, type PartInput, type PartKind, type StoredPart } from "../harness";
import type { CatalogKind } from "../marketplace/catalog";
import type { MarketplaceItem } from "../marketplace/item";
import { itemToPart } from "../marketplace/to-part";
import { partTitle } from "./data";
import { samePart } from "../parts";
import { scanPart } from "../scan";
import { SKILL_DESCRIPTION_MAX, cleanDescription, normalizeSkillName, validateSkill, type SkillFields } from "../skills";

/**
 * The AI guide's proposals, and how a reviewed proposal becomes a harness.
 *
 * Flow: the model calls propose_harness (input: ProposeHarnessInput, with refs it was shown),
 * the server checks every ref and turns it into a GuideProposal for the checklist, the person edits it,
 * and "Create it" sends a CreateFromProposal back. planGuideHarness re-checks that from scratch against
 * the person's own parts and the catalog (nothing from the model or the browser is trusted) and builds the
 * harness with the same compose logic as the Combine page and the same part shape as Marketplace "add".
 * Saving (leak scan, caps, rate limit) is store.ts saveHarness. Pure and client-safe.
 */

export const MAX_PROPOSAL_PARTS = 60;
export const MAX_PROPOSAL_ITEMS = 10;
export const MAX_PROPOSAL_RULES = 8;
export const MAX_RULE_CHARS = 500;
export const MAX_WHY_CHARS = 200;
/** Section that new rules from the guide land in (AGENTS.md heading). */
export const GUIDE_RULE_SECTION = "From the Hangar guide";

const why = z.string().trim().min(1).max(MAX_WHY_CHARS);

/** What the model sends to propose_harness. Refs are the short ids it was shown (H1-3), never database ids. */
export const proposeHarnessInput = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(500).default(""),
  summary: z.string().trim().max(600).default(""),
  from_my_harnesses: z.array(z.object({ ref: z.string().max(20), why })).max(MAX_PROPOSAL_PARTS).default([]),
  marketplace: z.array(z.object({ slug: z.string().max(100), why })).max(MAX_PROPOSAL_ITEMS).default([]),
  new_rules: z.array(z.object({ text: z.string().trim().min(1).max(MAX_RULE_CHARS), why })).max(MAX_PROPOSAL_RULES).default([]),
});
export type ProposeHarnessInput = z.infer<typeof proposeHarnessInput>;

/** JSON Schema for the propose_harness tool, kept next to the zod schema it mirrors. */
export const PROPOSE_HARNESS_SCHEMA = {
  type: "object",
  properties: {
    name: { type: "string", description: "Short name for the new harness, under 80 characters, e.g. \"Lab Python projects\"." },
    description: { type: "string", description: "One sentence: what this harness is for." },
    summary: { type: "string", description: "Two or three plain sentences for the person: why this setup fits what they described." },
    from_my_harnesses: {
      type: "array",
      description: "Parts to reuse from the person's own harnesses. Use only refs returned by get_harness_parts.",
      items: {
        type: "object",
        properties: {
          ref: { type: "string", description: "Part ref from get_harness_parts, e.g. H1-3." },
          why: { type: "string", description: "One plain line: how this part helps with what they described." },
        },
        required: ["ref", "why"],
      },
    },
    marketplace: {
      type: "array",
      description: "Marketplace add-ons worth adding. Use only slugs returned by search_marketplace. At most 10.",
      items: {
        type: "object",
        properties: {
          slug: { type: "string" },
          why: { type: "string", description: "One plain line: how this add-on helps." },
        },
        required: ["slug", "why"],
      },
    },
    new_rules: {
      type: "array",
      description: "A few new plain-language rules for Claude (instructions it reads every session). At most 8, each under 500 characters.",
      items: {
        type: "object",
        properties: {
          text: { type: "string", description: "The rule, written as an instruction to Claude." },
          why: { type: "string", description: "One plain line: why this rule helps." },
        },
        required: ["text", "why"],
      },
    },
  },
  required: ["name", "description", "summary", "from_my_harnesses", "marketplace", "new_rules"],
} as const;

/** What the model sends to draft_skill. */
export const draftSkillInput = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().min(1).max(SKILL_DESCRIPTION_MAX),
  instructions: z.string().trim().min(1).max(8_000),
});
export type DraftSkillInput = z.infer<typeof draftSkillInput>;

export const DRAFT_SKILL_SCHEMA = {
  type: "object",
  properties: {
    name: { type: "string", description: "Lowercase letters, numbers and hyphens, e.g. commit-message-style." },
    description: { type: "string", description: "Starts with \"Use when\": says when Claude should use the skill. One or two sentences." },
    instructions: { type: "string", description: "Markdown steps Claude follows when it uses the skill: short numbered steps, then what to avoid." },
  },
  required: ["name", "description", "instructions"],
} as const;

/** A draft_skill input as the three editor fields, or the reason it can't be one. */
export function toSkillFields(input: DraftSkillInput): { ok: true; fields: SkillFields } | { ok: false; message: string } {
  const fields: SkillFields = {
    name: normalizeSkillName(input.name),
    description: cleanDescription(input.description),
    instructions: input.instructions.replace(/\r\n?/g, "\n").trim() + "\n",
  };
  const errors = validateSkill(fields);
  const first = Object.values(errors)[0];
  return first ? { ok: false, message: first } : { ok: true, fields };
}

/* ---------------- the checklist the person reviews ---------------- */

export type ProposalPart = { id: string; harnessId: string; harnessName: string; kind: PartKind; title: string; why: string };
export type ProposalItem = { slug: string; name: string; kind: CatalogKind; tagline: string; why: string };
export type ProposalRule = { text: string; why: string };

export type GuideProposal = {
  name: string;
  description: string;
  summary: string;
  parts: ProposalPart[];
  marketplace: ProposalItem[];
  rules: ProposalRule[];
  /** Deny (safety) rules per source harness. They always come along when any part of that harness is used. */
  safetyRules: Record<string, number>;
};

/**
 * Check the model's proposal against what it was actually shown: part refs must map to the person's parts,
 * slugs must be in the Marketplace. Returns the checklist, or the bad refs so the model can fix them.
 */
export function resolveProposal(
  input: ProposeHarnessInput,
  ctx: {
    partByRef: (ref: string) => StoredPart | undefined;
    harnessName: (id: string) => string | undefined;
    item: (slug: string) => MarketplaceItem | undefined;
    /** Every part of a harness (for counting the safety rules that come along). */
    partsOf: (harnessId: string) => StoredPart[];
  },
): { ok: true; proposal: GuideProposal } | { ok: false; unknownRefs: string[]; unknownSlugs: string[] } {
  const unknownRefs: string[] = [];
  const unknownSlugs: string[] = [];
  const parts: ProposalPart[] = [];
  const seenParts = new Set<string>();
  for (const pick of input.from_my_harnesses) {
    const p = ctx.partByRef(pick.ref.trim());
    if (!p) {
      unknownRefs.push(pick.ref);
      continue;
    }
    if (seenParts.has(p.id)) continue;
    seenParts.add(p.id);
    parts.push({ id: p.id, harnessId: p.harness_id, harnessName: ctx.harnessName(p.harness_id) ?? "", kind: p.kind, title: partTitle(p), why: pick.why });
  }
  const marketplace: ProposalItem[] = [];
  const seenSlugs = new Set<string>();
  for (const pick of input.marketplace) {
    const item = ctx.item(pick.slug.trim());
    if (!item) {
      unknownSlugs.push(pick.slug);
      continue;
    }
    if (seenSlugs.has(item.slug)) continue;
    seenSlugs.add(item.slug);
    marketplace.push({ slug: item.slug, name: item.name, kind: item.kind, tagline: item.tagline, why: pick.why });
  }
  if (unknownRefs.length || unknownSlugs.length) return { ok: false, unknownRefs, unknownSlugs };

  const safetyRules: Record<string, number> = {};
  for (const id of new Set(parts.map((p) => p.harnessId))) {
    safetyRules[id] = ctx.partsOf(id).filter((p) => p.kind === "permission" && p.content.effect === "deny").length;
  }
  return {
    ok: true,
    proposal: {
      name: input.name,
      description: input.description,
      summary: input.summary,
      parts,
      marketplace,
      rules: dedupeRules(input.new_rules),
      safetyRules,
    },
  };
}

function dedupeRules(rules: ProposalRule[]): ProposalRule[] {
  const seen = new Set<string>();
  return rules.filter((r) => {
    const k = r.text.replace(/\s+/g, " ").trim().toLowerCase();
    return seen.has(k) ? false : (seen.add(k), true);
  });
}

/* ---------------- "Create it" ---------------- */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** What the browser sends when the person clicks "Create it" (after editing the checklist). */
export const createFromProposal = z.object({
  name: z.string().trim().min(1, "Give the new harness a name.").max(80, "Keep the name under 80 characters."),
  description: z.string().trim().max(500, "Keep the description under 500 characters.").default(""),
  partIds: z.array(z.string().regex(UUID)).max(MAX_PROPOSAL_PARTS).default([]),
  slugs: z.array(z.string().max(100).regex(SLUG)).max(MAX_PROPOSAL_ITEMS).default([]),
  rules: z
    .array(z.string().trim().max(MAX_RULE_CHARS, `Keep each rule under ${MAX_RULE_CHARS} characters.`))
    .max(MAX_PROPOSAL_RULES)
    .default([]),
});
export type CreateFromProposal = z.input<typeof createFromProposal>;

export type GuidePlan =
  | {
      ok: true;
      harness: HarnessInput;
      /** Source harnesses (composed_from). */
      harnessIds: string[];
      /** Picks left out because the harness already had a part with that name. */
      skipped: string[];
    }
  | { ok: false; message: string };

/**
 * A rule part name from its text: "guide-always-run-the-tests", unique among `taken`.
 * If the leak scan flags the text (or the name made from it), the name is the plain "guide-rule", so a
 * finding never repeats a secret or an email address through the part's name.
 */
export function ruleName(text: string, taken: Set<string>): string {
  const slug = text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .slice(0, 6)
    .join("-");
  const candidate = slug ? `guide-${slug}` : "guide-rule";
  const flagged = scanPart({ kind: "rule", name: candidate, content: { text } }).length > 0;
  const base = flagged ? "guide-rule" : candidate;
  let name = base.slice(0, 120);
  for (let i = 2; taken.has(`rule:${name}`); i++) name = `${base.slice(0, 120)}-${i}`;
  taken.add(`rule:${name}`);
  return name;
}

/**
 * Build the harness for a reviewed proposal.
 * - `ownParts`: every part of every harness the signed-in person owns (loaded server-side by user id).
 * - `item`: Marketplace lookup by slug (the real catalog, not the model's words).
 * Parts from the person's harnesses go through compose() exactly like the Combine page, so the safety (deny)
 * rules of every source harness come along. A clash between two picked parts keeps the one listed first.
 */
export function planGuideHarness(raw: unknown, ctx: { ownParts: StoredPart[]; item: (slug: string) => MarketplaceItem | undefined }): GuidePlan {
  const parsed = createFromProposal.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const custom = issue && issue.code === "custom" ? null : issue?.message;
    const field = issue?.path[0];
    if (field === "name" || field === "description" || field === "rules") return { ok: false, message: custom ?? "Check the fields and try again." };
    return { ok: false, message: "That proposal isn't valid any more. Ask the guide again." };
  }
  const input = parsed.data;

  const byId = new Map(ctx.ownParts.map((p) => [p.id, p]));
  const partIds = [...new Set(input.partIds)];
  if (partIds.some((id) => !byId.has(id))) {
    return { ok: false, message: "Some picked parts aren't in your harnesses any more (a harness changed since the guide answered). Ask the guide again." };
  }
  const slugs = [...new Set(input.slugs)];
  const items = slugs.map((s) => ctx.item(s));
  if (items.some((i) => !i)) return { ok: false, message: "Some picked add-ons aren't in the Marketplace any more. Ask the guide again." };
  const rules = input.rules.map((r) => r.replace(/\s+/g, " ").trim()).filter(Boolean);

  // 1. The person's own parts, through the Combine page's compose logic.
  const harnessIds = [...new Set(partIds.map((id) => byId.get(id)!.harness_id))];
  const sourceParts = ctx.ownParts.filter((p) => harnessIds.includes(p.harness_id));
  let parts: PartInput[] = [];
  if (partIds.length) {
    let r = compose({ sourceParts, selectedPartIds: partIds });
    if (!r.ok && r.conflicts.length && !r.unknownIds.length) {
      // Same kind and name in two picked parts with different contents: keep the one listed first.
      const order = new Map(partIds.map((id, i) => [id, i]));
      const resolutions: Record<string, string> = {};
      for (const c of r.conflicts) {
        const picked = c.options.filter((o) => order.has(o.partId)).sort((a, b) => order.get(a.partId)! - order.get(b.partId)!);
        resolutions[c.key] = (picked[0] ?? c.options[0]).partId;
      }
      r = compose({ sourceParts, selectedPartIds: partIds, resolutions });
    }
    if (!r.ok) return { ok: false, message: "Some picked parts clash with each other. Untick one of the parts with the same name and try again." };
    parts = r.parts;
  }

  // 2. Marketplace add-ons, as the same one part each that Marketplace "Add to a harness" creates.
  const skipped: string[] = [];
  for (const item of items as MarketplaceItem[]) {
    const part = itemToPart(item);
    if (parts.some((p) => samePart(p, part))) {
      skipped.push(item.name);
      continue;
    }
    parts.push(part);
  }

  // 3. New rules from the guide.
  const taken = new Set(parts.map(keyOf));
  const texts = new Set(parts.filter((p) => p.kind === "rule").map((p) => (p.content as { text: string }).text.trim().toLowerCase()));
  for (const text of rules) {
    if (texts.has(text.toLowerCase())) continue;
    texts.add(text.toLowerCase());
    parts.push({ kind: "rule", name: ruleName(text, taken), content: { text, section: GUIDE_RULE_SECTION } });
  }

  if (!parts.length) return { ok: false, message: "Pick at least one thing to include." };
  const harness = harnessInput.safeParse({ name: input.name, description: input.description || undefined, parts });
  if (!harness.success) return { ok: false, message: "This harness would have too many parts. Untick a few and try again." };
  return { ok: true, harness: harness.data, harnessIds, skipped };
}
