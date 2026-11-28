import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { sharedHarnessExists } from "@/lib/server/shared-exists";
import { RESERVED_MARKETPLACE_SEGMENTS, isCatalogSlug } from "@/lib/marketplace/catalog-slugs";

const SHARED = /^\/marketplace\/h\/([^/]+)\/?$/;
const ITEM = /^\/marketplace\/([^/]+)\/?$/;

// Auth checks live in each page and server action (via userDb() / auth()), as Clerk recommends.
// The one exception to "the proxy does nothing" is Marketplace links that don't work. They are rewritten to a
// prerendered 404 page before anything renders, so they get a real 404 status and never add a cache entry:
// - an unknown catalog slug (/marketplace/<slug>) goes to /marketplace/missing;
// - a shared-harness link that doesn't work (never shared, unpublished, mistyped) goes to /marketplace/h.
export default clerkMiddleware(async (_auth, req) => {
  const path = req.nextUrl.pathname;
  const item = ITEM.exec(path);
  if (item && !RESERVED_MARKETPLACE_SEGMENTS.includes(item[1]) && !isCatalogSlug(item[1])) {
    return NextResponse.rewrite(new URL("/marketplace/missing", req.url), { status: 404 });
  }
  const m = SHARED.exec(path);
  if (!m) return;
  const exists = await sharedHarnessExists(m[1]);
  if (exists === false) return NextResponse.rewrite(new URL("/marketplace/h", req.url), { status: 404 });
});

export const config = {
  matcher: [
    // Skip Next internals, static files and the MCP endpoint (it authenticates with Hangar tokens, not Clerk).
    "/((?!_next|api/mcp$|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/api/((?!mcp$).*)",
    // Marketplace links always run the 404 check, even when they end like a file (/marketplace/x.png); the pattern
    // above skips those, and they would otherwise render the [slug] page and store a cache entry for it.
    "/marketplace/:slug",
    "/marketplace/h/:slug",
  ],
};
