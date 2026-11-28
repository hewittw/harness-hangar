import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { listHarnesses, loadParts } from "./store";
import { catalogSearch, getMarketplaceItem } from "../marketplace/providers";
import type { GuideDeps } from "../guide/tools";
import type { GuideClient } from "../guide/run";

/**
 * Server wiring for the AI guide: whether it's configured, the SDK client, and the tool handlers'
 * data access for one signed-in person. Reads go through store.ts (service-role client, every query
 * filtered by userId), so the model can only ever see this person's own harnesses. Nothing here writes.
 */

/**
 * The guide is on when the server has an Anthropic API key. Checked by presence only, on the server only:
 * pages pass the boolean down, never the key. Call it during request-time rendering (after auth(), cookies()
 * or connection()), never inside "use cache" or a prerendered page, or the build-time value gets baked in.
 * (The /make loading skeleton is the one exception: it only uses it for sizing.)
 */
export function guideConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

export function guideClient(): GuideClient {
  // Explicit key: the server should never fall back to another credential source for a public site.
  // Two SDK retries cover brief 429/5xx blips; the per-request timeout keeps a stuck call from hanging the function,
  // and runGuide's DEADLINE_MS stops the whole request well before the route's maxDuration.
  return new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 2, timeout: 50_000 });
}

export function guideDeps(userId: string): GuideDeps {
  return {
    listHarnesses: async () => (await listHarnesses(userId)).map((h) => ({ id: h.id, name: h.name, description: h.description, counts: h.counts })),
    loadParts: (ids) => loadParts(userId, ids),
    // Catalog only, synchronously: the guide suggests checked add-ons, not community harnesses (#33).
    searchMarketplace: (q, kind) => catalogSearch({ q, kind, limit: 8 }).items,
    getItem: (slug) => getMarketplaceItem(slug),
  };
}
