import catalogData from "@/data/marketplace/catalog.json";

/**
 * Every catalog slug, for the proxy (src/proxy.ts): an unknown /marketplace/<slug> is rewritten to a prerendered 404
 * before the page renders, so it gets a real 404 status and never adds a cache entry for a junk slug.
 * Reads the raw JSON on purpose (no zod, no scan), to keep the proxy bundle small.
 */
const SLUGS: ReadonlySet<string> = new Set((catalogData as { slug: string }[]).map((e) => e.slug));

/** Path segments under /marketplace that are routes of their own, not catalog slugs. */
export const RESERVED_MARKETPLACE_SEGMENTS: readonly string[] = ["h", "missing"];

/** Catalog slugs are lowercase words joined by hyphens: never a dot, so "x.png" is always junk. */
const SLUG_SHAPE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isCatalogSlug(slug: string): boolean {
  return SLUG_SHAPE.test(slug) && SLUGS.has(slug);
}
