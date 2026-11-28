import { getCatalog, getCollections } from "./catalog";
import { fromCatalogEntry, type MarketplaceItem } from "./item";
import { searchMarketplace, type ItemProvider, type SearchQuery } from "./search";

/**
 * Server-side wiring: the item providers the Marketplace searches. Community harnesses join here later.
 * Imports the catalog JSON, so only server code (pages, the API route, server actions) uses this file.
 */

let catalogItems: MarketplaceItem[] | undefined;

export const catalogProvider: ItemProvider = () => (catalogItems ??= getCatalog().map(fromCatalogEntry));

export const PROVIDERS: readonly ItemProvider[] = [catalogProvider];

export function marketplaceSearch(query: SearchQuery) {
  return searchMarketplace(query, { providers: PROVIDERS, collections: getCollections() });
}

export function getMarketplaceItem(slug: string): MarketplaceItem | undefined {
  for (const provide of PROVIDERS) {
    const hit = provide().find((i) => i.slug === slug);
    if (hit) return hit;
  }
  return undefined;
}

export function allMarketplaceItems(): MarketplaceItem[] {
  const seen = new Set<string>();
  return PROVIDERS.flatMap((p) => p()).filter((i) => (seen.has(i.slug) ? false : (seen.add(i.slug), true)));
}
