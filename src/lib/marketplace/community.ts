import { PART_KINDS, type PartInput, type PartKind } from "../harness";
import { scanHarnessMeta, scanParts } from "../scan";
import { plainFindings } from "../parts";
import type { MarketplaceItem } from "./item";

/**
 * Community harnesses: harnesses Hangar users chose to share in the Marketplace.
 * Pure helpers (no database, no catalog import), shared by the website, the MCP tools and the tests.
 * Database access lives in src/lib/server/community.ts.
 */

export type PartCounts = Record<PartKind, number>;

/** One public harness as the Marketplace lists it. Never holds the owner's id or email. */
export type CommunityRow = {
  slug: string;
  name: string;
  description: string | null;
  publisherName: string;
  publishedAt: string;
  counts: PartCounts;
};

export const emptyCounts = (): PartCounts => Object.fromEntries(PART_KINDS.map((k) => [k, 0])) as PartCounts;

export function countKinds(kinds: readonly { kind: string }[]): PartCounts {
  const counts = emptyCounts();
  for (const { kind } of kinds) if (kind in counts) counts[kind as PartKind]++;
  return counts;
}

export const totalParts = (counts: PartCounts) => Object.values(counts).reduce((a, b) => a + b, 0);

/** A community harness as a Marketplace item, so it shows up in the same search and grid as the catalog. */
export function communityItem(row: CommunityRow): MarketplaceItem {
  const description = row.description?.trim() ?? "";
  return {
    slug: row.slug,
    source: "community",
    kind: "harness",
    name: row.name,
    tagline: description || `A Claude Code setup shared by ${row.publisherName}.`,
    description,
    author: row.publisherName,
    authorHandle: null,
    sourceUrl: `/marketplace/h/${row.slug}`,
    homepage: null,
    license: null,
    // "community" as a tag, so searching for the word finds every shared harness.
    tags: ["community"],
    official: false,
    install: { method: "manual" },
    verifiedAt: null,
    community: { publisher: row.publisherName, publishedAt: row.publishedAt, counts: row.counts },
  };
}

// ---------- share links ----------

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SLUG_BASE_MAX = 50;

/** "My Setup (v2)!" -> "my-setup-v2". Empty or symbol-only names become "harness". */
export function slugBase(name: string): string {
  const base = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_BASE_MAX)
    .replace(/-+$/, "");
  return base || "harness";
}

const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";

/** Six random letters and digits (no look-alikes), so share links can't be guessed or collide with the catalog. */
export function randomSuffix(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  return [...random(6)].map((b) => ALPHABET[b % ALPHABET.length]).join("");
}

export function makeSlug(name: string, suffix: string = randomSuffix()): string {
  return `${slugBase(name)}-${suffix}`;
}

export const isSlug = (s: unknown): s is string => typeof s === "string" && s.length >= 3 && s.length <= 80 && SLUG_RE.test(s);

// ---------- the public display name ----------

export const PUBLISHER_MAX = 40;
/**
 * Words nobody may publish under, because the name would look official. Matched as whole words, ignoring case,
 * accents and punctuation, after mapping look-alike digits and Cyrillic/Greek letters to Latin, splitting camelCase
 * and joining spaced-out letters: "Anthr0pic", "Сlaude" (Cyrillic С), "ClaudeBot", "Hangar-Team" and "A d m i n" are
 * refused, while "Claudette", "Philanthropic Phil", "Unofficial Jane" and "Badminton Bob" are fine.
 */
export const RESERVED_PUBLISHER_WORDS = ["anthropic", "claude", "hangar", "official", "admin", "moderator"] as const;

// Cyrillic and Greek letters that look like Latin ones (upper and lower case), plus look-alike digits and symbols.
const CONFUSABLE: Record<string, string> = {
  а: "a", в: "b", е: "e", к: "k", м: "m", н: "h", о: "o", р: "p", с: "c", т: "t", у: "y", х: "x", і: "i", ј: "j", ӏ: "l", ѕ: "s", ԁ: "d", ԛ: "q", ԝ: "w",
  А: "A", В: "B", Е: "E", К: "K", М: "M", Н: "H", О: "O", Р: "P", С: "C", Т: "T", У: "Y", Х: "X", І: "I", Ј: "J", Ѕ: "S",
  α: "a", β: "b", ε: "e", ι: "i", κ: "k", ν: "v", ο: "o", ρ: "p", τ: "t", υ: "u", χ: "x",
  Α: "A", Β: "B", Ε: "E", Ζ: "Z", Η: "H", Ι: "I", Κ: "K", Μ: "M", Ν: "N", Ο: "O", Ρ: "P", Τ: "T", Υ: "Y", Χ: "X",
  "0": "o", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", $: "s", "!": "i", "|": "l",
};

/** The words of a display name as the reserved-name check sees them, with "1" read as `one` ("l" or "i"). */
function nameWords(name: string, one: "l" | "i"): string[] {
  const latin = [...name.normalize("NFKD")]
    .map((c) => (c === "1" ? one : (CONFUSABLE[c] ?? c)))
    .join("")
    .replace(/[\u0300-\u036f]/g, "")
    // camelCase: "ClaudeBot" -> "Claude Bot".
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase();
  const tokens = latin.split(/[^a-z]+/).filter(Boolean);
  // Runs of single letters are one word: "A n t h r o p i c" -> "anthropic".
  const words: string[] = [];
  let run = "";
  for (const t of tokens) {
    if (t.length === 1) run += t;
    else {
      if (run) words.push(run);
      run = "";
      words.push(t);
    }
  }
  if (run) words.push(run);
  return words;
}

/** Brand words: also refused at the start of a word ("claudeai", "CLAUDEBOT", "Hangarteam"), except real names. */
const RESERVED_PREFIXES = ["anthropic", "claude", "hangar"] as const;
const PREFIX_ALLOWED = new Set(["claudette", "claudettes", "claudel", "claudell", "claudelle", "claudene", "claudine", "claudius"]);
/** Other forms of the role words. */
const RESERVED_FORMS = ["administrator", "administrators", "sysadmin", "moderators", "mods", "officials", "officially"];

/**
 * Whether a display name contains a reserved word (see RESERVED_PUBLISHER_WORDS): as a whole word or its plural, a
 * word starting with a brand word (unless it's a real name such as Claudette), or a reserved word split by spaces or
 * punctuation ("Cla-ude", "Clau de").
 */
export function isReservedPublisherName(name: string): boolean {
  const reserved = new Set<string>([...RESERVED_PUBLISHER_WORDS.flatMap((w) => [w, `${w}s`]), ...RESERVED_FORMS]);
  const hit = (w: string) => reserved.has(w) || (!PREFIX_ALLOWED.has(w) && RESERVED_PREFIXES.some((p) => w.startsWith(p)));
  return (["l", "i"] as const).some((one) => {
    const words = nameWords(name, one);
    if (words.some(hit)) return true;
    // Two or three neighbouring words that together spell a reserved word exactly.
    for (let i = 0; i < words.length; i++) {
      for (const n of [2, 3]) {
        if (i + n <= words.length && reserved.has(words.slice(i, i + n).join(""))) return true;
      }
    }
    return false;
  });
}
export const ANONYMOUS = "Anonymous";
const EMAIL_LIKE = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/;

/** The name shown on a shared harness: the Clerk username if there is one, else "Anonymous". Never the email. */
export function defaultPublisherName(user: { username?: string | null } | null | undefined): string {
  const u = user?.username?.trim();
  return u && cleanPublisherName(u).ok ? u : ANONYMOUS;
}

export function cleanPublisherName(raw: unknown): { ok: true; value: string } | { ok: false; message: string } {
  if (typeof raw !== "string") return { ok: false, message: "Pick a display name." };
  const value = raw.replace(/\s+/g, " ").trim();
  if (!value) return { ok: true, value: ANONYMOUS };
  if (value.length > PUBLISHER_MAX) return { ok: false, message: `Keep the display name under ${PUBLISHER_MAX} characters.` };
  if (CONTROL.test(raw)) return { ok: false, message: "The display name has characters that can't be shown. Use plain letters and numbers." };
  if (EMAIL_LIKE.test(value)) return { ok: false, message: "Don't use an email address as your display name. Pick a name or use Anonymous." };
  if (isReservedPublisherName(value)) {
    return { ok: false, message: "That display name could make people think the harness is official (from Anthropic, Claude or Hangar). Pick a different name." };
  }
  if (scanHarnessMeta({ name: value }).length) {
    return { ok: false, message: "That display name looks like it has something private in it. Pick a different name." };
  }
  return { ok: true, value };
}

// ---------- changes after sharing (#57) ----------

/** Cache tag of the Marketplace's list of shared harnesses. */
export const COMMUNITY_TAG = "community-harnesses";

/** Shown by every save that made a shared harness private again because its content changed. */
export const UNPUBLISHED_NOTICE =
  "This harness was shared in the Marketplace. Because it changed, it's now private again. Re-share it from the website after checking it.";

// ---------- the review before sharing ----------

export type PublicPart = { kind: PartKind; name: string; detail: string };
export type HookWarning = { name: string; when: string; commands: string[] };

export type ShareReview = {
  /** Leak-scan findings in plain words. Sharing is blocked while there are any. */
  findings: string[];
  /** Exactly what becomes public, part by part, besides the name and description. */
  parts: PublicPart[];
  hooks: HookWarning[];
  /** Allow rules: things Claude may do without asking, for anyone who installs this. */
  allows: string[];
  counts: PartCounts;
};

const cut = (s: string, n = 160) => {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length > n ? `${one.slice(0, n - 1)}…` : one;
};

export function partDetail(p: PartInput): string {
  switch (p.kind) {
    case "rule":
      return cut(p.content.text);
    case "skill":
      return `${p.content.files.length} ${p.content.files.length === 1 ? "file" : "files"}: ${cut(p.content.files.map((f) => f.path).join(", "), 120)}`;
    case "agent":
      return cut(p.content.content);
    case "mcp_server": {
      const c = p.content.config;
      if (typeof c.url === "string") return `Connects to ${cut(c.url, 120)}`;
      if (typeof c.command === "string") return `Runs ${cut([c.command, ...(Array.isArray(c.args) ? c.args : [])].join(" "), 120)}`;
      return "MCP tool settings";
    }
    case "permission":
      return `${p.content.effect}: ${p.content.rule}`;
    case "hook":
      return `${hookWhen(p)}: ${cut(p.content.hooks.map((h) => h.command).join(" ; "), 120)}`;
  }
}

function hookWhen(p: Extract<PartInput, { kind: "hook" }>): string {
  return `On ${p.content.event}${p.content.matcher ? ` (${p.content.matcher})` : ""}`;
}

/** Re-runs the leak scan and lists what sharing would make public. Used for the review step and right before publishing. */
export function reviewForShare(h: { name: string; description?: string | null; parts: PartInput[] }): ShareReview {
  const findings = plainFindings([...scanHarnessMeta(h), ...scanParts(h.parts)]);
  return {
    findings,
    parts: h.parts.map((p) => ({ kind: p.kind, name: p.name, detail: partDetail(p) })),
    hooks: h.parts.flatMap((p) => (p.kind === "hook" ? [{ name: p.name, when: hookWhen(p), commands: p.content.hooks.map((x) => x.command) }] : [])),
    allows: h.parts.flatMap((p) => (p.kind === "permission" && p.content.effect === "allow" ? [p.content.rule] : [])),
    counts: countKinds(h.parts),
  };
}

// ---------- changes after sharing ----------

/**
 * The hooks and allow rules a shared harness had when it was shared (or last re-checked), as stable keys.
 * A hook's key includes its event, matcher and commands, so changing what an existing hook runs counts as new.
 */
export function riskyKeys(parts: PartInput[]): string[] {
  return parts.flatMap((p) => {
    if (p.kind === "hook") return [`hook\u001f${p.name}\u001f${p.content.event}\u001f${p.content.matcher ?? ""}\u001f${p.content.hooks.map((h) => h.command).join("\n")}`];
    if (p.kind === "permission" && p.content.effect === "allow") return [`allow\u001f${p.content.rule}`];
    return [];
  });
}

export type NewRisky = { hooks: HookWarning[]; allows: string[] };

/**
 * Hooks and allow rules in a public harness that weren't there (or ran something else) when it was shared:
 * saves keep a shared harness public, so the owner needs to know these are now visible to everyone.
 * A null snapshot (shared before Hangar kept one) counts every hook and allow rule as new.
 */
export function newSinceShared(parts: PartInput[], snapshot: readonly string[] | null): NewRisky {
  const seen = new Set(snapshot ?? []);
  const fresh = parts.filter((p) => {
    const [key] = riskyKeys([p]);
    return key !== undefined && !seen.has(key);
  });
  const r = reviewForShare({ name: "-", parts: fresh });
  return { hooks: r.hooks, allows: r.allows };
}

// ---------- copying into your own harnesses ----------

const NAME_MAX = 80;

/** The name for a copy: the original name if it's free, else "Name (copy)", "Name (copy 2)", … within 80 characters. */
export function copyName(name: string, taken: Iterable<string>): string {
  const used = new Set([...taken].map((n) => n.toLowerCase()));
  const base = name.trim().slice(0, NAME_MAX) || "Shared harness";
  if (!used.has(base.toLowerCase())) return base;
  for (let i = 1; i < 1000; i++) {
    const suffix = i === 1 ? " (copy)" : ` (copy ${i})`;
    const candidate = `${base.slice(0, NAME_MAX - suffix.length).trimEnd()}${suffix}`;
    if (!used.has(candidate.toLowerCase())) return candidate;
  }
  return `${base.slice(0, NAME_MAX - 7)} ${randomSuffix()}`;
}
