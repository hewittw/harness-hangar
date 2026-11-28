import { z } from "zod";
import newsData from "@/data/news.json";
import { CATALOG_KIND_LABELS, getCatalogEntry, type CatalogEntry } from "../marketplace/catalog";

/**
 * "Worth adding": hand-picked recent Claude Code news (features, skills, MCP servers, plugins).
 * The data lives in `src/data/news.json`; every item was checked at its source.
 */

export const NEWS_KINDS = ["feature", "skill", "mcp_server", "plugin", "hook", "agent", "harness"] as const;
export type NewsKind = (typeof NEWS_KINDS)[number];

export const NEWS_KIND_LABELS: Record<NewsKind, string> = {
  feature: "Claude Code feature",
  skill: CATALOG_KIND_LABELS.skill,
  mcp_server: CATALOG_KIND_LABELS.mcp_server,
  plugin: CATALOG_KIND_LABELS.plugin,
  hook: CATALOG_KIND_LABELS.hook,
  agent: CATALOG_KIND_LABELS.agent,
  harness: CATALOG_KIND_LABELS.harness,
};

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD")
  .refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d), {
    message: "not a real date",
  });

export const newsItemSchema = z
  .object({
    /** Short and plain, under 70 characters. */
    title: z.string().min(1).max(70),
    /** When it was released or announced, as stated at the source. */
    date: isoDate,
    /** One plain sentence a newcomer understands. */
    summary: z.string().min(1).max(170),
    source_url: z
      .string()
      .url()
      .refine((u) => u.startsWith("https://"), { message: "must be an https URL" }),
    kind: z.enum(NEWS_KINDS),
    /** The matching Marketplace entry, if there is one. */
    marketplace_slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).nullable(),
  })
  .strict();
export type NewsItem = z.infer<typeof newsItemSchema>;

export const newsFileSchema = z
  .object({
    /** The day these items were last checked against their sources. */
    verified_at: isoDate,
    items: z.array(newsItemSchema).min(10).max(20),
  })
  .strict();

export type CuratedNewsItem = NewsItem & { entry: CatalogEntry | null };

let cached: { verifiedAt: string; items: CuratedNewsItem[] } | undefined;

/** The curated items, newest first, each joined to its Marketplace entry. Throws if the file is malformed. */
export function getCuratedNews(): { verifiedAt: string; items: CuratedNewsItem[] } {
  if (cached) return cached;
  const file = newsFileSchema.parse(newsData);
  const items = file.items
    .map((item) => ({ ...item, entry: item.marketplace_slug ? (getCatalogEntry(item.marketplace_slug) ?? null) : null }))
    .sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
  cached = { verifiedAt: file.verified_at, items };
  return cached;
}

/** "github.com", "www.anthropic.com" → "anthropic.com": a short, honest label for where a link goes. */
export function sourceLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** "2026-11-20" → "Nov 20, 2026", the same everywhere (no server time zone surprises). */
export function formatNewsDate(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}
