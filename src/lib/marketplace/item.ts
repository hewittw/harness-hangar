import type { CatalogEntry, CatalogInstall, CatalogKind } from "./catalog";
import type { PartKind } from "../harness";

/**
 * One thing you can find in the Marketplace: an entry from the researched catalog (`source: "catalog"`),
 * or a harness a Hangar user shared (`source: "community"`, see ./community.ts).
 *
 * This file only has types and pure helpers (no catalog import), so client components can use it.
 */
export type MarketplaceItem = {
  slug: string;
  source: "catalog" | "community";
  kind: CatalogKind;
  name: string;
  tagline: string;
  description: string;
  /** The org or person, as named at the source. */
  author: string;
  /** GitHub user or org for the avatar, when the source is on github.com. */
  authorHandle: string | null;
  sourceUrl: string;
  homepage: string | null;
  license: string | null;
  tags: string[];
  official: boolean;
  install: CatalogInstall;
  verifiedAt: string | null;
  /** Only on community harnesses: who shared it (their chosen display name), when, and what's inside. */
  community?: { publisher: string; publishedAt: string; counts: Record<PartKind, number> };
};

/** Where an item's own page is: catalog entries at /marketplace/<slug>, community harnesses at /marketplace/h/<slug>. */
export function itemHref(item: Pick<MarketplaceItem, "slug" | "source">): string {
  return item.source === "community" ? `/marketplace/h/${item.slug}` : `/marketplace/${item.slug}`;
}

const GITHUB_OWNER = /^https:\/\/github\.com\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))(?:\/|$)/;

/** The GitHub owner in a github.com URL ("anthropics" for https://github.com/anthropics/skills), or null. */
export function githubOwner(url: string): string | null {
  return url.match(GITHUB_OWNER)?.[1] ?? null;
}

export function fromCatalogEntry(e: CatalogEntry): MarketplaceItem {
  return {
    slug: e.slug,
    source: "catalog",
    kind: e.kind,
    name: e.name,
    tagline: e.tagline,
    description: e.description,
    author: e.author,
    authorHandle: githubOwner(e.source_url) ?? (e.homepage ? githubOwner(e.homepage) : null),
    sourceUrl: e.source_url,
    homepage: e.homepage ?? null,
    license: e.license ?? null,
    tags: e.tags,
    official: e.official,
    install: e.install,
    verifiedAt: e.verified_at,
  };
}

/** Up to two letters for a name: "Word documents (docx)" -> "WD", "Playwright" -> "PL". */
export function monogram(name: string): string {
  const words = name
    .replace(/\([^)]*\)/g, " ")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
  if (!words.length) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

/** Initials for an author with no avatar: "Trail of Bits" -> "TB", "vercel-labs" -> "VL". */
export function initials(author: string): string {
  return monogram(author.replace(/\bof\b|\bthe\b/gi, " "));
}
