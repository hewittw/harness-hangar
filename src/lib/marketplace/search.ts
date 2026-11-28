import type { CatalogKind } from "./catalog";
import type { MarketplaceItem } from "./item";
import { MARKET_KINDS, MAX_QUERY } from "./kinds";

/**
 * Marketplace search. Pure: give it item providers (the catalog, and the community harnesses Hangar users shared)
 * and the collections, and it returns one page of results plus a cursor for the next page.
 *
 * Ranking: every word you type must match somewhere. A match in the name beats a match in the tags,
 * which beats the tagline, which beats the description. Official items win ties.
 *
 * Exact results always come first, ranked exactly as above. Only when they are few (under FEW_EXACT) does the
 * search add more, after them:
 *   1. Synonyms: items where every word matches, counting a few everyday words as their synonym too
 *      ("faster" also finds "performance", "db" finds "database").
 *   2. Close matches, only if there is still nothing at all: items that match some of the meaningful words
 *      (filler like "make" and "my" ignored), most words matched first. For "make my react app faster".
 * `loose: true` means no item matched the words exactly, so every result is a synonym or close match.
 */

export type ItemProvider = () => readonly MarketplaceItem[];
export type CollectionLike = { id: string; slugs: readonly string[] };

export type SearchQuery = {
  q?: string | null;
  kind?: CatalogKind | null;
  collection?: string | null;
  cursor?: string | null;
  limit?: number;
  /** Only these slugs (the "Saved" filter). An empty list matches nothing. */
  only?: readonly string[] | null;
  /** Only items from this source (the "Community" filter shows harnesses Hangar users shared). */
  source?: MarketplaceItem["source"] | null;
};

export type SearchPage = {
  items: MarketplaceItem[];
  /** Pass back as `cursor` for the next page; null on the last page. */
  nextCursor: string | null;
  /** How many items match, across all pages. */
  total: number;
  /** Matches per kind before the kind filter, for the chip counts. */
  kindCounts: Record<CatalogKind, number>;
  /** Community harnesses that match, before the kind and source filters, for the Community chip's count. */
  communityCount: number;
  /** True when nothing matched every word, so these are close matches (some of the words). */
  loose?: boolean;
};

export const PAGE_SIZE = 24;
export const MAX_LIMIT = 48;

/** Field weights, far enough apart that the best field decides the order. */
export const WEIGHTS = { name: 1000, tags: 100, tagline: 10, author: 2, description: 1 } as const;
type Field = keyof typeof WEIGHTS;

/** Lowercase, no accents, punctuation to spaces: "Word (docx)" -> "word docx". */
export function normalize(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function terms(q: string | null | undefined): string[] {
  const n = normalize((q ?? "").slice(0, MAX_QUERY));
  return [...new Set(n.split(" ").filter(Boolean))].slice(0, 8);
}

type Indexed = { item: MarketplaceItem; fields: Record<Field, { text: string; words: string[] }>; order: number };

/** Normalized fields per item object, so repeated searches don't redo the text work (items are immutable). */
const fieldCache = new WeakMap<MarketplaceItem, Indexed["fields"]>();

function index(item: MarketplaceItem, order: number): Indexed {
  const hit = fieldCache.get(item);
  if (hit) return { item, order, fields: hit };
  const built = buildIndex(item, order);
  fieldCache.set(item, built.fields);
  return built;
}

function buildIndex(item: MarketplaceItem, order: number): Indexed {
  const kind = MARKET_KINDS.find((k) => k.kind === item.kind);
  const f = (s: string) => {
    const text = normalize(s);
    return { text, words: text.split(" ") };
  };
  return {
    item,
    order,
    fields: {
      name: f(item.name),
      // The kind's words count as tags, so "mcp" or "hook" finds every item of that kind.
      tags: f([...item.tags, kind?.chip ?? "", kind?.label ?? "", item.kind].join(" ")),
      tagline: f(item.tagline),
      author: f(item.author),
      description: f(item.description),
    },
  };
}

/** Everyday words people type that the catalog says another way. Each also matches the words listed. Keep it small. */
export const SYNONYMS: Record<string, readonly string[]> = {
  fast: ["performance", "speed"],
  faster: ["performance", "speed"],
  speed: ["performance"],
  slow: ["performance"],
  perf: ["performance"],
  test: ["testing", "tests"],
  tests: ["testing", "test"],
  testing: ["test", "tests"],
  bug: ["debug", "debugging"],
  bugs: ["debug", "debugging"],
  db: ["database", "postgres", "sql"],
  database: ["postgres", "sql"],
  docs: ["documentation", "document"],
  website: ["web"],
  site: ["web"],
  deploy: ["deployment", "devops"],
  secure: ["security"],
  safe: ["safety", "security"],
  review: ["reviewer", "code review"],
  write: ["writing"],
};

/** Filler words ignored by the close-match fallback (never by the exact search). */
const FILLER = new Set(
  "a an the my me i we our to for of and or in on at with by from how do does can could please want need make makes get use using help better more some that this it its is are be into".split(" "),
);

/** 1 for a whole word, 0.7 for the start of a word, 0.4 inside a word (3+ letters), else 0. */
function quality(term: string, field: { text: string; words: string[] }): number {
  if (field.words.includes(term)) return 1;
  if (field.words.some((w) => w.startsWith(term))) return 0.7;
  if (term.length >= 3 && field.text.includes(term)) return 0.4;
  return 0;
}

/** The item's score for the query terms, or 0 if any term matches nowhere. */
export function scoreItem(item: MarketplaceItem, q: string): number {
  return score(index(item, 0), terms(q), normalize(q), false);
}

/** Exact results below this count get synonym (and, if still none, close-match) results added after them. */
export const FEW_EXACT = 5;

/** The best weighted match for one term in any field; with `synonyms`, a synonym counts a little less than the word. */
function termScore(ix: Indexed, t: string, synonyms: boolean): number {
  let best = 0;
  for (const field of Object.keys(WEIGHTS) as Field[]) best = Math.max(best, WEIGHTS[field] * quality(t, ix.fields[field]));
  if (!synonyms) return best;
  for (const alt of SYNONYMS[t] ?? []) {
    const n = normalize(alt);
    for (const field of Object.keys(WEIGHTS) as Field[]) {
      const f = ix.fields[field];
      const q = n.includes(" ") ? (f.text.includes(n) ? 1 : 0) : quality(n, f);
      best = Math.max(best, 0.8 * WEIGHTS[field] * q);
    }
  }
  return best;
}

/** Close-match score: how many meaningful words matched (most first), then how well. 0 if none matched. */
function looseScore(ix: Indexed, ts: string[]): number {
  let matched = 0;
  let total = 0;
  for (const t of ts) {
    const s = termScore(ix, t, true);
    if (s > 0) {
      matched++;
      total += s;
    }
  }
  return matched ? matched * 100_000 + total : 0;
}

function score(ix: Indexed, ts: string[], phrase: string, synonyms: boolean): number {
  let total = 0;
  for (const t of ts) {
    const best = termScore(ix, t, synonyms);
    if (best === 0) return 0;
    total += best;
  }
  const name = ix.fields.name.text;
  if (name === phrase) total += 5000;
  else if (name.startsWith(phrase)) total += 500;
  return total;
}

const byOfficialThenOrder = (a: Indexed, b: Indexed) => Number(b.item.official) - Number(a.item.official) || a.order - b.order;

/** No query and no collection: mix the kinds so the first rows show a bit of everything. */
function interleave(list: Indexed[]): Indexed[] {
  const queues = MARKET_KINDS.map((k) => list.filter((x) => x.item.kind === k.kind).sort(byOfficialThenOrder));
  const out: Indexed[] = [];
  while (queues.some((q) => q.length)) for (const q of queues) if (q.length) out.push(q.shift()!);
  return out;
}

/** The offset in a cursor: 0 when there is none, null when one was given but isn't valid. */
export function parseCursor(cursor: string | null | undefined): number | null {
  if (cursor === null || cursor === undefined || cursor === "") return 0;
  return /^\d{1,6}$/.test(cursor) ? Number(cursor) : null;
}

export function emptyKindCounts(): Record<CatalogKind, number> {
  return Object.fromEntries(MARKET_KINDS.map((k) => [k.kind, 0])) as Record<CatalogKind, number>;
}

export function searchMarketplace(
  query: SearchQuery,
  sources: { providers: readonly ItemProvider[]; collections?: readonly CollectionLike[] },
): SearchPage {
  // Merge providers; the first one to offer a slug wins.
  const seen = new Set<string>();
  let all: Indexed[] = [];
  for (const provide of sources.providers) {
    for (const item of provide()) {
      if (seen.has(item.slug)) continue;
      seen.add(item.slug);
      all.push(index(item, all.length));
    }
  }

  // An unknown collection id is ignored, so an old shared link still shows results.
  const collection = query.collection ? sources.collections?.find((c) => c.id === query.collection) : undefined;
  if (collection) {
    const rank = new Map(collection.slugs.map((s, i) => [s, i]));
    all = all.filter((x) => rank.has(x.item.slug)).map((x) => ({ ...x, order: rank.get(x.item.slug)! }));
  }
  if (query.only) {
    const only = new Set(query.only);
    all = all.filter((x) => only.has(x.item.slug));
  }

  const ts = terms(query.q);
  let ranked: Indexed[];
  let loose = false;
  if (ts.length) {
    const phrase = normalize(query.q ?? "");
    const rank = (scorer: (x: Indexed) => number, skip?: Set<Indexed>) =>
      all
        .filter((x) => !skip?.has(x))
        .map((x) => ({ x, s: scorer(x) }))
        .filter((r) => r.s > 0)
        .sort(
          (a, b) =>
            b.s - a.s ||
            Number(b.x.item.official) - Number(a.x.item.official) ||
            a.x.item.name.localeCompare(b.x.item.name, "en") ||
            (a.x.item.slug < b.x.item.slug ? -1 : 1),
        )
        .map((r) => r.x);
    // Exact first, untouched. Synonym and close matches only ever add results after them.
    const exact = rank((x) => score(x, ts, phrase, false));
    ranked = exact;
    if (exact.length < FEW_EXACT) {
      ranked = [...exact, ...rank((x) => score(x, ts, phrase, true), new Set(exact))];
      const meaningful = ts.filter((t) => !FILLER.has(t) && t.length >= 2);
      if (!ranked.length && meaningful.length && ts.length > 1) ranked = rank((x) => looseScore(x, meaningful));
      loose = exact.length === 0 && ranked.length > 0;
    }
  } else if (collection) {
    ranked = all.sort((a, b) => a.order - b.order);
  } else if (query.kind) {
    ranked = all.sort(byOfficialThenOrder);
  } else {
    ranked = interleave(all);
  }

  const kindCounts = emptyKindCounts();
  let communityCount = 0;
  for (const x of ranked) {
    kindCounts[x.item.kind]++;
    if (x.item.source === "community") communityCount++;
  }

  const matches = ranked.filter((x) => (!query.kind || x.item.kind === query.kind) && (!query.source || x.item.source === query.source));
  const limit = Math.min(MAX_LIMIT, Math.max(1, Math.floor(query.limit ?? PAGE_SIZE)));
  const offset = parseCursor(query.cursor);
  // A malformed cursor gets an empty last page, never page one again (that would repeat items).
  if (offset === null) return { items: [], nextCursor: null, total: matches.length, kindCounts, communityCount, ...(loose ? { loose } : {}) };
  const end = offset + limit;
  return {
    items: matches.slice(offset, end).map((x) => x.item),
    nextCursor: end < matches.length ? String(end) : null,
    total: matches.length,
    kindCounts,
    communityCount,
    ...(loose ? { loose } : {}),
  };
}
