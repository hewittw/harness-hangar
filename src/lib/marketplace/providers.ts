import { getCatalog, getCollections } from "./catalog";
import { fromCatalogEntry, type MarketplaceItem } from "./item";
import { searchMarketplace, type ItemProvider, type SearchPage, type SearchQuery } from "./search";
import { communityItem } from "./community";

/**
 * Server-side wiring: the item providers the Marketplace searches.
 * - The catalog: static JSON, loaded once per server instance. The sync helpers below cover only the catalog.
 * - Community harnesses: shared by Hangar users, read from the database (cached for a minute, see server/community.ts).
 * Imports the catalog JSON and the database, so only server code (pages, the API route, server actions, MCP) uses this file.
 */

let catalogItems: MarketplaceItem[] | undefined;

export const catalogProvider: ItemProvider = () => (catalogItems ??= getCatalog().map(fromCatalogEntry));

export const PROVIDERS: readonly ItemProvider[] = [catalogProvider];

/** Shared harnesses as Marketplace items, newest first. Never throws (an empty list on a database error). */
export async function communityItems(): Promise<MarketplaceItem[]> {
  // Loaded on first use, so the catalog helpers (and their unit tests) never pull in the database code.
  const { listCommunityRows } = await import("../server/community");
  return (await listCommunityRows()).map(communityItem);
}

/**
 * Search the catalog and the community harnesses. Async because community harnesses come from the database.
 * The catalog always wins a slug clash (share links have a random suffix, so this shouldn't happen).
 */
export async function marketplaceSearch(query: SearchQuery): Promise<SearchPage> {
  // Collections are hand-picked catalog entries, so a collection view never needs the database.
  const community = query.collection ? [] : await communityItems();
  return searchMarketplace(query, { providers: [catalogProvider, () => community], collections: getCollections() });
}

/** Search the catalog only, synchronously (no database). */
export function catalogSearch(query: SearchQuery): SearchPage {
  return searchMarketplace(query, { providers: PROVIDERS, collections: getCollections() });
}

/** A catalog entry by slug. Community harnesses have their own lookup: findMarketplaceItem or getCommunityHarness. */
export function getMarketplaceItem(slug: string): MarketplaceItem | undefined {
  for (const provide of PROVIDERS) {
    const hit = provide().find((i) => i.slug === slug);
    if (hit) return hit;
  }
  return undefined;
}

/** A catalog entry or a community harness by slug. */
export async function findMarketplaceItem(slug: string): Promise<MarketplaceItem | undefined> {
  return getMarketplaceItem(slug) ?? (await communityItems()).find((i) => i.slug === slug);
}

/** Every catalog entry (the prerendered /marketplace/<slug> pages and "More like this"). */
export function allMarketplaceItems(): MarketplaceItem[] {
  const seen = new Set<string>();
  return PROVIDERS.flatMap((p) => p()).filter((i) => (seen.has(i.slug) ? false : (seen.add(i.slug), true)));
}
