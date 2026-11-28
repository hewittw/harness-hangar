import { notFound } from "next/navigation";

/**
 * /marketplace/missing is not a page. It is where the proxy (src/proxy.ts) rewrites an unknown /marketplace/<slug>:
 * notFound() runs while this page is prerendered, so the response is a real 404 status and the junk slug never
 * reaches the /marketplace/[slug] route (which would render it and store a cache entry for it).
 */
// Nothing to navigate to instantly here: it only ever renders the 404 (also skips dev's instant-navigation check).
export const instant = false;

export default function MissingMarketplaceItem() {
  notFound();
}
