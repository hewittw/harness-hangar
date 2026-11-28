import { describe, expect, it } from "vitest";
import type { MarketplaceItem } from "./item";
import { FEW_EXACT, MAX_LIMIT, PAGE_SIZE, SYNONYMS, parseCursor, scoreItem, searchMarketplace, terms, type ItemProvider } from "./search";
import { catalogProvider, catalogSearch } from "./providers";
import { getCollections } from "./catalog";

function item(slug: string, over: Partial<MarketplaceItem> = {}): MarketplaceItem {
  return {
    slug,
    source: "catalog",
    kind: "skill",
    name: slug,
    tagline: "A tagline",
    description: "A description",
    author: "Someone",
    authorHandle: null,
    sourceUrl: `https://example.com/${slug}`,
    homepage: null,
    license: null,
    tags: ["dev"],
    official: false,
    install: { method: "manual" },
    verifiedAt: null,
    ...over,
  };
}

const run = (items: MarketplaceItem[], q: Parameters<typeof searchMarketplace>[0], collections = []) =>
  searchMarketplace(q, { providers: [() => items], collections });

describe("scoring", () => {
  // Each item mentions "zebra" in exactly one field.
  const inName = item("in-name", { name: "Zebra helper" });
  const inTags = item("in-tags", { name: "Helper B", tags: ["design"], tagline: "x", description: "y" });
  const inTagline = item("in-tagline", { name: "Helper C", tagline: "Draws a zebra" });
  const inDescription = item("in-description", { name: "Helper D", description: "Mentions a zebra once." });

  it("ranks name > tags > tagline > description", () => {
    const items = [inDescription, inTagline, inTags, inName];
    const r1 = run(items, { q: "zebra" });
    expect(r1.items.map((i) => i.slug)).toEqual(["in-name", "in-tagline", "in-description"]);
    // Tags: search a tag word that only appears in tags for one item and in the name/tagline/description of others.
    const tagged = item("tagged", { name: "Plain", tags: ["design"] });
    const named = item("named", { name: "Design kit" });
    const lined = item("lined", { name: "Other", tagline: "For design work" });
    const described = item("described", { name: "Another", description: "Good for design." });
    const r2 = run([described, lined, tagged, named], { q: "design" });
    expect(r2.items.map((i) => i.slug)).toEqual(["named", "tagged", "lined", "described"]);
  });

  it("a weak name match still beats a whole-word tag match", () => {
    expect(scoreItem(item("a", { name: "Databases" }), "data")).toBeGreaterThan(scoreItem(item("b", { tags: ["data"] }), "data"));
  });

  it("uses official as the tiebreak", () => {
    const a = item("a-plain", { name: "Mail tool" });
    const b = item("b-official", { name: "Mail tool", official: true });
    expect(run([a, b], { q: "mail" }).items.map((i) => i.slug)).toEqual(["b-official", "a-plain"]);
  });

  it("requires every word to match somewhere", () => {
    const gh = item("gh", { name: "GitHub", kind: "mcp_server" });
    const gl = item("gl", { name: "GitLab", kind: "mcp_server" });
    expect(run([gh, gl], { q: "github mcp" }).items.map((i) => i.slug)).toEqual(["gh"]);
    expect(run([gh, gl], { q: "nothing-like-this" }).total).toBe(0);
  });

  it("matches the kind's words (\"mcp\" finds MCP tools) and ignores case and punctuation", () => {
    const m = item("m", { name: "Linear", kind: "mcp_server" });
    expect(run([m, item("s")], { q: "MCP" }).items.map((i) => i.slug)).toEqual(["m"]);
    expect(run([item("w", { name: "Word documents (docx)" })], { q: "DOCX!" }).total).toBe(1);
  });

  it("puts an exact name match first", () => {
    const exact = item("exact", { name: "Playwright" });
    const longer = item("longer", { name: "Playwright test runner", official: true });
    expect(run([longer, exact], { q: "playwright" }).items[0].slug).toBe("exact");
  });

  it("counts a few everyday words as their synonym (\"faster\" finds \"performance\")", () => {
    const perf = item("perf", { name: "Profiler", tags: ["performance"] });
    expect(run([perf, item("other")], { q: "faster" }).items.map((i) => i.slug)).toEqual(["perf"]);
    // The word itself still ranks above a synonym match.
    const direct = item("direct", { name: "Faster builds" });
    expect(run([perf, direct], { q: "faster" }).items.map((i) => i.slug)).toEqual(["direct", "perf"]);
  });

  it("leaves exact results alone when there are enough of them: no synonym results added", () => {
    const sites = Array.from({ length: FEW_EXACT }, (_, i) => item(`site-${i}`, { name: `Site tool ${i}` }));
    const web = item("web", { name: "Web helper" }); // "site" also means "web", but only as a fallback
    const page = run([web, ...sites], { q: "site" });
    expect(page.items.map((i) => i.slug)).toEqual(sites.map((x) => x.slug));
    expect(page.loose).toBeUndefined();
  });

  it("adds synonym results only after the exact ones, even when the synonym hits a stronger field", () => {
    const exactInDescription = item("exact", { name: "Helper", description: "Runs on any site." });
    const synonymInName = item("syn", { name: "Web builder" });
    const page = run([synonymInName, exactInDescription], { q: "site" });
    expect(page.items.map((i) => i.slug)).toEqual(["exact", "syn"]);
    expect(page.loose).toBeUndefined(); // there was an exact match
    // With no exact match at all, the synonym results are flagged as close matches.
    expect(run([synonymInName], { q: "site" })).toMatchObject({ total: 1, loose: true });
  });

  it("has no picture or photo synonyms (they matched unrelated tools)", () => {
    expect(SYNONYMS.photos).toBeUndefined();
    expect(SYNONYMS.pictures).toBeUndefined();
  });

  it("falls back to close matches for a plain-English query, most words matched first, and says so", () => {
    const react = item("react", { name: "React helper", tags: ["react", "performance"] });
    const reactOnly = item("react-only", { name: "React docs" });
    const unrelated = item("unrelated", { name: "Mail tool" });
    const page = run([unrelated, reactOnly, react], { q: "make my react app faster" });
    expect(page.loose).toBe(true);
    expect(page.items.map((i) => i.slug)).toEqual(["react", "react-only"]);
    // An exact match never sets loose, and filler words alone find nothing.
    expect(run([react], { q: "react" }).loose).toBeUndefined();
    expect(run([react, unrelated], { q: "how do i" }).total).toBe(0);
  });

  it("splits and trims the query", () => {
    expect(terms("  GitHub   MCP  github ")).toEqual(["github", "mcp"]);
    expect(terms("")).toEqual([]);
    expect(terms(null)).toEqual([]);
  });
});

describe("filters", () => {
  const items = [
    item("s1", { kind: "skill" }),
    item("m1", { kind: "mcp_server" }),
    item("m2", { kind: "mcp_server", official: true }),
    item("h1", { kind: "hook" }),
  ];

  it("filters by kind and still counts every kind", () => {
    const r = run(items, { kind: "mcp_server" });
    expect(r.items.map((i) => i.slug)).toEqual(["m2", "m1"]); // official first
    expect(r.total).toBe(2);
    expect(r.kindCounts).toMatchObject({ skill: 1, mcp_server: 2, hook: 1, agent: 0 });
  });

  it("filters by collection, in the collection's order; unknown collections are ignored", () => {
    const collections = [{ id: "picks", slugs: ["h1", "s1", "missing"] }];
    expect(run(items, { collection: "picks" }, collections as never).items.map((i) => i.slug)).toEqual(["h1", "s1"]);
    expect(run(items, { collection: "nope" }, collections as never).total).toBe(4);
  });

  it("filters to saved slugs; an empty saved list matches nothing", () => {
    expect(run(items, { only: ["m1", "h1"] }).items.map((i) => i.slug).sort()).toEqual(["h1", "m1"]);
    expect(run(items, { only: [] }).total).toBe(0);
  });

  it("mixes kinds when there is no query", () => {
    const kinds = run(items, {}).items.map((i) => i.kind);
    expect(kinds.slice(0, 3)).toEqual(["skill", "mcp_server", "hook"]);
  });

  it("merges providers; the first provider wins a duplicate slug", () => {
    const community: ItemProvider = () => [item("s1", { source: "community", name: "Other" }), item("c1", { source: "community" })];
    const r = searchMarketplace({}, { providers: [() => items, community] });
    expect(r.total).toBe(5);
    expect(r.items.find((i) => i.slug === "s1")?.source).toBe("catalog");
    expect(r.items.find((i) => i.slug === "c1")?.source).toBe("community");
  });
});

describe("paging", () => {
  const many = Array.from({ length: 61 }, (_, i) => item(`item-${String(i).padStart(2, "0")}`, { name: `Tool ${i}` }));

  it("returns pages of 24 that join up with no gaps or repeats", () => {
    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const r = run(many, { cursor });
      expect(r.total).toBe(61);
      expect(r.items.length).toBeLessThanOrEqual(PAGE_SIZE);
      seen.push(...r.items.map((i) => i.slug));
      cursor = r.nextCursor;
      pages++;
    } while (cursor);
    expect(pages).toBe(3);
    expect(seen).toHaveLength(61);
    expect(new Set(seen).size).toBe(61);
    expect(seen).toEqual(run(many, { limit: 48 }).items.map((i) => i.slug).concat(run(many, { cursor: "48", limit: 48 }).items.map((i) => i.slug)));
  });

  it("pages a search the same way", () => {
    const first = run(many, { q: "tool", limit: 10 });
    const second = run(many, { q: "tool", limit: 10, cursor: first.nextCursor });
    expect(first.nextCursor).toBe("10");
    expect(second.items[0].slug).not.toBe(first.items[0].slug);
    expect(new Set([...first.items, ...second.items].map((i) => i.slug)).size).toBe(20);
  });

  it("has no next cursor on the last page, and an empty page past the end", () => {
    expect(run(many, { cursor: "48" }).nextCursor).toBeNull();
    expect(run(many, { cursor: "48" }).items).toHaveLength(13);
    expect(run(many, { cursor: "500" }).items).toEqual([]);
  });

  it("clamps the limit; a malformed cursor gets an empty last page instead of page one again", () => {
    expect(run(many, { limit: 1000 }).items).toHaveLength(MAX_LIMIT);
    expect(run(many, { limit: 0 }).items).toHaveLength(1);
    expect(parseCursor(null)).toBe(0);
    expect(parseCursor("")).toBe(0);
    expect(parseCursor("24")).toBe(24);
    for (const bad of ["abc", "-1", "24.5", "1e3", "9999999999999"]) {
      expect(parseCursor(bad), bad).toBeNull();
      const r = run(many, { cursor: bad });
      expect(r.items, bad).toEqual([]);
      expect(r.nextCursor, bad).toBeNull();
      expect(r.total).toBe(61);
    }
  });

  it("gives the same results when called again (cached text index)", () => {
    expect(run(many, { q: "tool 1" }).items.map((i) => i.slug)).toEqual(run(many, { q: "tool 1" }).items.map((i) => i.slug));
  });
});

describe("the real catalog", () => {
  it("serves all 248+ items through the catalog provider, every one a catalog item", () => {
    const all = catalogProvider();
    expect(all.length).toBeGreaterThanOrEqual(200);
    expect(all.every((i) => i.source === "catalog")).toBe(true);
  });

  it("pages through everything with no repeats", () => {
    const slugs: string[] = [];
    let cursor: string | null = null;
    do {
      const r = catalogSearch({ cursor });
      slugs.push(...r.items.map((i) => i.slug));
      cursor = r.nextCursor;
    } while (cursor);
    expect(new Set(slugs).size).toBe(catalogProvider().length);
  });

  it("keeps a word with plenty of exact results exactly as before (\"site\" stays about sites)", () => {
    const page = catalogSearch({ q: "site", limit: 48 });
    expect(page.loose).toBeUndefined();
    expect(page.total).toBeGreaterThanOrEqual(FEW_EXACT);
    for (const i of page.items) expect(scoreItem(i, "site"), i.slug).toBeGreaterThan(0);
  });

  it("\"photos\" no longer brings up search or security tools", () => {
    const names = catalogSearch({ q: "photos" }).items.map((i) => i.name.toLowerCase());
    expect(names.some((n) => n.includes("brave") || n.includes("snyk"))).toBe(false);
  });

  it("finds something for \"make my react app faster\"", () => {
    const page = catalogSearch({ q: "make my react app faster" });
    expect(page.total).toBeGreaterThan(0);
    expect(page.loose).toBe(true);
  });

  it("finds GitHub's MCP server first for \"github\" with the MCP filter", () => {
    const r = catalogSearch({ q: "github", kind: "mcp_server" });
    expect(r.items[0].name.toLowerCase()).toContain("github");
  });

  it("every collection filters to its entries", () => {
    for (const c of getCollections()) {
      const r = catalogSearch({ collection: c.id, limit: 48 });
      expect(r.total, c.id).toBeGreaterThan(0);
      expect(r.items.every((i) => c.slugs.includes(i.slug)), c.id).toBe(true);
    }
  });
});
