import type { CatalogKind } from "./catalog";

/**
 * The Marketplace's kind filters, in display order, with the words the page uses.
 * Client-safe (no catalog import). The URL uses the short `param` values, so links read well: ?kind=mcp.
 */
export const MARKET_KINDS: readonly { kind: CatalogKind; param: string; chip: string; label: string }[] = [
  { kind: "skill", param: "skills", chip: "Skills", label: "Skill" },
  { kind: "mcp_server", param: "mcp", chip: "MCP tools", label: "MCP tool" },
  { kind: "agent", param: "subagents", chip: "Subagents", label: "Subagent" },
  { kind: "plugin", param: "plugins", chip: "Plugins", label: "Plugin" },
  { kind: "hook", param: "hooks", chip: "Hooks", label: "Hook" },
  { kind: "harness", param: "harnesses", chip: "Harnesses", label: "Harness" },
];

/** The "Saved" chip's URL value. Saved items are filtered by slug, not by kind. */
export const SAVED_PARAM = "saved";
/** The "Community" chip's URL value: harnesses Hangar users shared. Filtered by source, not by kind. */
export const COMMUNITY_PARAM = "community";

export type KindFilter = CatalogKind | "saved" | "community" | null;

/** What a chip filter means for the search: a kind, or the community source. ("Saved" is handled by slugs.) */
export function filterToQuery(filter: KindFilter): { kind: CatalogKind | null; source: "community" | null } {
  if (filter === "community") return { kind: null, source: "community" };
  if (!filter || filter === "saved") return { kind: null, source: null };
  return { kind: filter, source: null };
}

export function kindLabel(kind: CatalogKind): string {
  return MARKET_KINDS.find((k) => k.kind === kind)?.label ?? kind;
}

/** ?kind= value -> filter. Accepts the short params and the catalog kind names; anything else means "All". */
export function parseKindParam(value: string | null | undefined): KindFilter {
  if (!value) return null;
  if (value === SAVED_PARAM) return "saved";
  if (value === COMMUNITY_PARAM) return "community";
  return MARKET_KINDS.find((k) => k.param === value || k.kind === value)?.kind ?? null;
}

export function kindParam(filter: KindFilter): string | null {
  if (!filter) return null;
  if (filter === "saved") return SAVED_PARAM;
  if (filter === "community") return COMMUNITY_PARAM;
  return MARKET_KINDS.find((k) => k.kind === filter)?.param ?? null;
}

/** Longest search the page and API accept. */
export const MAX_QUERY = 100;

/** The marketplace URL for a search, keeping only the parts that are set (?q=&kind=&c=). */
export function marketplaceHref(s: { q?: string | null; kind?: KindFilter; collection?: string | null }): string {
  const p = new URLSearchParams();
  const q = s.q?.trim();
  if (q) p.set("q", q.slice(0, MAX_QUERY));
  const k = kindParam(s.kind ?? null);
  if (k) p.set("kind", k);
  if (s.collection) p.set("c", s.collection);
  const qs = p.toString();
  return qs ? `/marketplace?${qs}` : "/marketplace";
}
