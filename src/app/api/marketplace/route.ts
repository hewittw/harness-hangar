import type { NextRequest } from "next/server";
import { marketplaceSearch } from "@/lib/marketplace/providers";
import { MAX_QUERY, parseKindParam } from "@/lib/marketplace/kinds";
import { PAGE_SIZE } from "@/lib/marketplace/search";

/**
 * Public Marketplace search: GET /api/marketplace?q=&kind=&c=&cursor=
 * Returns { items, nextCursor, total, kindCounts } in pages of 24.
 * The "Saved" filter (kind=saved) takes the saved slugs in `slugs` (comma separated), because saves live in
 * the visitor's account or browser, and this route is public and the same for everyone.
 */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const kind = parseKindParam(p.get("kind"));
  const only =
    kind === "saved" || p.has("slugs")
      ? (p.get("slugs") ?? "")
          .split(",")
          .filter((s) => s.length <= 100 && SLUG.test(s))
          .slice(0, 1000)
      : null;
  const page = marketplaceSearch({
    q: p.get("q")?.slice(0, MAX_QUERY) ?? null,
    kind: kind === "saved" ? null : kind,
    collection: p.get("c"),
    cursor: p.get("cursor"),
    limit: PAGE_SIZE,
    only,
  });
  return Response.json(page, {
    headers: { "Cache-Control": only ? "private, no-store" : "public, max-age=60, s-maxage=3600, stale-while-revalidate=86400" },
  });
}
