import { describe, expect, it } from "vitest";
import catalogData from "@/data/marketplace/catalog.json";
import collectionsData from "@/data/marketplace/collections.json";
import {
  CATALOG_KINDS,
  CATALOG_VERIFIED_AT,
  catalogEntrySchema,
  collectionSchema,
  getCatalog,
  getCatalogEntry,
  getCollectionEntries,
  getCollections,
  scanCatalogEntry,
  type CatalogEntry,
} from "./catalog";

const raw = catalogData as unknown[];
const rawCollections = collectionsData as unknown[];

describe("marketplace catalog data", () => {
  it("has at least 200 entries", () => {
    expect(raw.length).toBeGreaterThanOrEqual(200);
  });

  it("every entry parses", () => {
    for (const e of raw) {
      const r = catalogEntrySchema.safeParse(e);
      expect(r.success, r.success ? "" : `${(e as { slug?: string }).slug}: ${r.error.message}`).toBe(true);
    }
  });

  it("covers every kind", () => {
    const kinds = new Set(getCatalog().map((e) => e.kind));
    for (const k of CATALOG_KINDS) expect(kinds.has(k), k).toBe(true);
  });

  it("slugs are unique", () => {
    const slugs = getCatalog().map((e) => e.slug);
    const dups = slugs.filter((s, i) => slugs.indexOf(s) !== i);
    expect(dups).toEqual([]);
  });

  it("source and homepage URLs are https", () => {
    for (const e of getCatalog()) {
      expect(e.source_url.startsWith("https://"), e.slug).toBe(true);
      if (e.homepage) expect(e.homepage.startsWith("https://"), e.slug).toBe(true);
    }
  });

  it("every entry carries the verification date", () => {
    for (const e of getCatalog()) expect(e.verified_at, e.slug).toBe(CATALOG_VERIFIED_AT);
  });

  it("every entry passes the leak scan (no secrets, emails or home paths)", () => {
    const failures = getCatalog().flatMap((e) => scanCatalogEntry(e).map((f) => `${e.slug}: ${f.where}: ${f.issue}`));
    expect(failures).toEqual([]);
  });

  it("MCP servers come with a command or a config", () => {
    for (const e of getCatalog().filter((x) => x.kind === "mcp_server")) {
      expect(e.install.method, e.slug).toBe("mcp_add");
      expect(Boolean(e.install.commands?.length || e.install.config), e.slug).toBe(true);
    }
  });

  it("plugin installs use the /plugin or claude plugin commands", () => {
    for (const e of getCatalog().filter((x) => x.install.method === "plugin")) {
      expect(e.install.commands?.length, e.slug).toBeGreaterThan(0);
      for (const c of e.install.commands ?? []) expect(c, e.slug).toMatch(/^(\/plugin |claude plugin )/);
    }
  });

  it("plugin install commands name a marketplace (name@marketplace, not owner/repo)", () => {
    for (const e of getCatalog()) {
      for (const c of e.install.commands ?? []) {
        const m = c.match(/^(?:\/plugin|claude plugin) install (\S+)/);
        if (m) expect(m[1], e.slug).toMatch(/^[\w.-]+@[\w.-]+$/);
      }
    }
  });

  it("copy installs give the user something to copy", () => {
    for (const e of getCatalog().filter((x) => x.install.method === "copy")) {
      expect(Boolean(e.install.commands?.length || e.install.config), e.slug).toBe(true);
    }
  });
});

describe("marketplace collections", () => {
  it("has 8 to 10 collections that parse", () => {
    expect(rawCollections.length).toBeGreaterThanOrEqual(8);
    expect(rawCollections.length).toBeLessThanOrEqual(10);
    for (const c of rawCollections) expect(collectionSchema.safeParse(c).success).toBe(true);
  });

  it("collection ids are unique", () => {
    const ids = getCollections().map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("every collection slug exists in the catalog", () => {
    const slugs = new Set(getCatalog().map((e) => e.slug));
    const missing = getCollections().flatMap((c) => c.slugs.filter((s) => !slugs.has(s)).map((s) => `${c.id}: ${s}`));
    expect(missing).toEqual([]);
  });

  it("labels have no emoji", () => {
    for (const c of getCollections()) expect(/\p{Extended_Pictographic}/u.test(c.label + c.title), c.id).toBe(false);
  });
});

describe("catalog loader helpers", () => {
  it("finds an entry by slug", () => {
    const first = getCatalog()[0];
    expect(getCatalogEntry(first.slug)).toBe(first);
    expect(getCatalogEntry("no-such-entry")).toBeUndefined();
  });

  it("returns a collection's entries in order", () => {
    const c = getCollections()[0];
    expect(getCollectionEntries(c).map((e) => e.slug)).toEqual(c.slugs);
  });
});

describe("scanCatalogEntry", () => {
  const base: CatalogEntry = {
    slug: "x",
    kind: "mcp_server",
    name: "X",
    tagline: "t",
    description: "d",
    author: "a",
    source_url: "https://example.com",
    tags: ["dev"],
    official: false,
    install: { method: "mcp_add", config: { type: "http", url: "https://example.com/mcp" } },
    verified_at: CATALOG_VERIFIED_AT,
  };

  it("passes a clean entry", () => {
    expect(scanCatalogEntry(base)).toEqual([]);
  });

  it("flags an email or a home path anywhere in the entry", () => {
    expect(scanCatalogEntry({ ...base, description: "write to someone@acme.io" }).length).toBeGreaterThan(0);
    expect(scanCatalogEntry({ ...base, install: { method: "manual", notes: "cd /Users/alice/code" } }).length).toBeGreaterThan(0);
  });

  it("flags a literal secret in an MCP config", () => {
    const config = { type: "http", url: "https://example.com/mcp", headers: { Authorization: "Bearer " + "a1B2c3D4e5".repeat(4) } };
    expect(scanCatalogEntry({ ...base, install: { method: "mcp_add", config } }).length).toBeGreaterThan(0);
    const ok = { ...config, headers: { Authorization: "Bearer ${API_TOKEN}" } };
    expect(scanCatalogEntry({ ...base, install: { method: "mcp_add", config: ok } })).toEqual([]);
  });
});
