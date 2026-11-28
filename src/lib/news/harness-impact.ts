import { changeKind, type Bullet, type Release } from "./changelog";

/**
 * "What this means for your harness": a plain-words line for a changelog release, made by
 * matching keywords to the parts of a harness. No AI involved, so it is cheap and predictable.
 */

export type HarnessArea = "rules" | "skills" | "mcp" | "hooks" | "permissions" | "subagents" | "plugins";

export const HARNESS_AREA_LABELS: Record<HarnessArea, string> = {
  rules: "rules (CLAUDE.md)",
  skills: "skills",
  mcp: "MCP tools",
  hooks: "hooks",
  permissions: "safety settings",
  subagents: "subagents",
  plugins: "plugins",
};

/** Keyword patterns per area. Order matters only for ties. */
const AREA_PATTERNS: [HarnessArea, RegExp][] = [
  ["hooks", /\bhooks?\b|\bPreToolUse\b|\bPostToolUse\b|\bSessionStart\b|\bUserPromptSubmit\b/i],
  ["skills", /\bskills?\b|\bslash commands?\b|\bcustom commands?\b/i],
  ["mcp", /\bMCP\b|\bmodel context protocol\b/i],
  ["permissions", /\bpermissions?\b|\ballow ?list\b|\bdeny\b|\bsandbox(ed|ing)?\b|\bauto mode\b|\bapproval\b/i],
  ["subagents", /\bsub-?agents?\b|\bagent teams?\b|\bbackground agents?\b|\bcustom agents?\b/i],
  // Not plain "memory": that also matches "runaway memory use".
  ["rules", /\bCLAUDE\.md\b|\bmemory files?\b|\bauto[- ]memory\b|\brules? files?\b|\boutput styles?\b/i],
  ["plugins", /\bplugins?\b|\bmarketplaces?\b/i],
];

/** How much a bullet counts toward an area, by what kind of change it is. */
const WEIGHT = { new: 3, improved: 2, other: 1, fixed: 1 } as const;

/** True if a bullet (or its sub-bullets) mentions one of the given areas. */
export function mentionsArea(b: Bullet, areas: HarnessArea[]): boolean {
  const found = areasIn([b.plain, ...b.children.map((c) => c.plain)].join(" "));
  return found.some((a) => areas.includes(a));
}

export function areasIn(text: string): HarnessArea[] {
  return AREA_PATTERNS.filter(([, re]) => re.test(text)).map(([a]) => a);
}

/** "a", "a and b", "a, b and c". */
export function listWords(words: string[]): string {
  if (words.length <= 1) return words[0] ?? "";
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

export type HarnessImpact = {
  /** The one plain sentence to show. */
  line: string;
  /** The parts of a harness this release touches most, strongest first (at most 3). */
  areas: HarnessArea[];
  /** True when the release adds something brand new to those parts (not just fixes or tweaks). */
  adds: boolean;
};

/**
 * Scores each harness area by the bullets that mention it and writes one sentence.
 * Returns null for a release with no bullets.
 */
export function harnessImpact(release: Release, maxAreas = 3): HarnessImpact | null {
  if (release.bullets.length === 0) return null;
  // Areas that got something brand new ("Added ...") rank by how many new things they got.
  const added = new Map<HarnessArea, number>();
  // Everything else (improvements, fixes) ranks by a weighted count.
  const touched = new Map<HarnessArea, number>();
  for (const b of release.bullets) {
    const kind = changeKind(b.plain);
    const text = [b.plain, ...b.children.map((c) => c.plain)].join(" ");
    for (const area of areasIn(text)) {
      if (kind === "new") added.set(area, (added.get(area) ?? 0) + 1);
      touched.set(area, (touched.get(area) ?? 0) + WEIGHT[kind]);
    }
  }
  const rank = (m: Map<HarnessArea, number>) =>
    [...m.entries()].sort((a, b) => b[1] - a[1] || (touched.get(b[0]) ?? 0) - (touched.get(a[0]) ?? 0)).map(([a]) => a);

  const newAreas = rank(added).slice(0, maxAreas);
  if (newAreas.length > 0) {
    const labels = listWords(newAreas.map((a) => HARNESS_AREA_LABELS[a]));
    return {
      line: `New options for ${labels}. If your harness uses ${newAreas.length === 1 ? "it" : "them"}, the new items below are worth a look.`,
      areas: newAreas,
      adds: true,
    };
  }
  const ranked = rank(touched);
  const fixedAreas = ranked.slice(0, maxAreas);
  if (fixedAreas.length > 0) {
    const labels = listWords(fixedAreas.map((a) => HARNESS_AREA_LABELS[a]));
    return {
      line: `Nothing brand new for your harness, but fixes and tweaks for ${labels}. Update Claude Code and ${fixedAreas.length === 1 ? "it" : "they"} should work more smoothly.`,
      areas: fixedAreas,
      adds: false,
    };
  }
  return {
    line: "Nothing here touches the parts of a harness, so your setup can stay as it is.",
    areas: [],
    adds: false,
  };
}
