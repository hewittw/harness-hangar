import { z } from "zod";
import { scanPart, type Finding } from "../scan";
import type { PartInput } from "../harness";
import catalogData from "@/data/marketplace/catalog.json";
import collectionsData from "@/data/marketplace/collections.json";

/**
 * The public marketplace catalog: real, published Claude Code add-ons (skills, MCP servers,
 * subagents, plugins, hooks and full setups). The data lives in `src/data/marketplace/*.json`;
 * this file is the single place that defines its shape and loads it.
 */

/** What an entry is. "agent" means a Claude Code subagent; "harness" is a full setup or template. */
export const CATALOG_KINDS = ["skill", "mcp_server", "agent", "plugin", "hook", "harness"] as const;
export type CatalogKind = (typeof CATALOG_KINDS)[number];

/** Plain-language labels for each kind, for filters and badges. */
export const CATALOG_KIND_LABELS: Record<CatalogKind, string> = {
  skill: "Skill",
  mcp_server: "MCP server",
  agent: "Subagent",
  plugin: "Plugin",
  hook: "Hook",
  harness: "Full setup",
};

/** The fixed list of topics an entry can be tagged with. */
export const CATALOG_TAGS = [
  "dev",
  "web",
  "mobile",
  "data",
  "database",
  "docs",
  "design",
  "writing",
  "research",
  "devops",
  "cloud",
  "security",
  "testing",
  "monitoring",
  "productivity",
  "communication",
  "project-management",
  "automation",
  "finance",
  "education",
  "media",
  "ai",
] as const;
export type CatalogTag = (typeof CATALOG_TAGS)[number];

/** How someone installs the entry. */
export const INSTALL_METHODS = ["mcp_add", "plugin", "skill_folder", "copy", "manual"] as const;
export type InstallMethod = (typeof INSTALL_METHODS)[number];

/** The date this catalog was last checked against its sources. */
export const CATALOG_VERIFIED_AT = "2026-11-27";

const httpsUrl = z
  .string()
  .url()
  .refine((u) => u.startsWith("https://"), { message: "must be an https URL" });

export const catalogInstallSchema = z
  .object({
    method: z.enum(INSTALL_METHODS),
    /** Commands to run, in order, exactly as the source documents them. Secrets are ${VAR} placeholders. */
    commands: z.array(z.string().min(1).max(500)).max(10).optional(),
    /**
     * For MCP servers: the server entry as it goes inside `mcpServers` in `.mcp.json`
     * (the same shape Hangar stores in an `mcp_server` part). For hooks: the `hooks` block for settings.json.
     */
    config: z.record(z.string(), z.unknown()).optional(),
    /** One or two plain sentences: sign-in steps, prerequisites, what to replace. */
    notes: z.string().max(400).optional(),
  })
  .strict();
export type CatalogInstall = z.infer<typeof catalogInstallSchema>;

export const catalogEntrySchema = z
  .object({
    slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "use lowercase kebab-case").max(80),
    kind: z.enum(CATALOG_KINDS),
    name: z.string().min(1).max(80),
    /** One line in plain words. */
    tagline: z.string().min(1).max(90),
    /** A short paragraph in our own words. */
    description: z.string().min(1).max(400),
    /** The org or person, as named at the source. */
    author: z.string().min(1).max(80),
    source_url: httpsUrl,
    homepage: httpsUrl.optional(),
    /** SPDX id, only when the license was seen at the source. */
    license: z.string().min(1).max(40).optional(),
    tags: z.array(z.enum(CATALOG_TAGS)).min(1).max(5),
    /**
     * True only when the publisher is Anthropic, the Model Context Protocol project
     * (modelcontextprotocol org), or the company that makes the product or service the
     * entry connects to or is about (Linear's server for Linear, Exa's server for the Exa API).
     * A project whose only "product" is the entry itself (Serena, GitMCP, DBHub) is not
     * official, and neither is a vendor's general advice that isn't about its own product.
     */
    official: z.boolean(),
    install: catalogInstallSchema,
    verified_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
  .strict();
export type CatalogEntry = z.infer<typeof catalogEntrySchema>;

export const collectionSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "use lowercase kebab-case"),
    title: z.string().min(1).max(60),
    /** A short label for chips and tabs. No emoji. */
    label: z.string().min(1).max(24),
    description: z.string().min(1).max(300),
    slugs: z.array(z.string()).min(3),
  })
  .strict();
export type Collection = z.infer<typeof collectionSchema>;

export const catalogSchema = z.array(catalogEntrySchema);
export const collectionsSchema = z.array(collectionSchema);

let cachedCatalog: CatalogEntry[] | undefined;
let cachedCollections: Collection[] | undefined;

/** Every catalog entry, validated once and cached. Throws if the data file is malformed. */
export function getCatalog(): CatalogEntry[] {
  cachedCatalog ??= catalogSchema.parse(catalogData);
  return cachedCatalog;
}

/** The curated collections, validated once and cached. */
export function getCollections(): Collection[] {
  cachedCollections ??= collectionsSchema.parse(collectionsData);
  return cachedCollections;
}

/** One entry by slug, or undefined. */
export function getCatalogEntry(slug: string): CatalogEntry | undefined {
  return getCatalog().find((e) => e.slug === slug);
}

/** The entries of a collection, in the collection's order. Unknown slugs are skipped. */
export function getCollectionEntries(collection: Collection): CatalogEntry[] {
  const bySlug = new Map(getCatalog().map((e) => [e.slug, e]));
  return collection.slugs.flatMap((s) => bySlug.get(s) ?? []);
}

/** Every string inside a value, for scanning. */
function collectStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => collectStrings(v, out));
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      out.push(k);
      collectStrings(v, out);
    }
  }
  return out;
}

/**
 * Run an entry through the same leak gate as user uploads: no secrets, emails or home paths
 * anywhere in it, and MCP configs must use ${VAR} placeholders for anything secret.
 */
export function scanCatalogEntry(entry: CatalogEntry): Finding[] {
  const name = entry.slug;
  const parts: PartInput[] = [{ kind: "rule", name, content: { text: collectStrings(entry).join("\n") } }];
  if (entry.kind === "mcp_server" && entry.install.config) {
    parts.push({ kind: "mcp_server", name, content: { config: entry.install.config } });
  }
  return parts.flatMap(scanPart);
}
