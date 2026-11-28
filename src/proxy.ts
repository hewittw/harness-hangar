import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { sharedHarnessExists } from "@/lib/server/shared-exists";

const SHARED = /^\/marketplace\/h\/([^/]+)\/?$/;

// Auth checks live in each page and server action (via userDb() / auth()), as Clerk recommends.
// One exception to "the proxy does nothing": a shared-harness link that doesn't work (never shared, unpublished,
// mistyped) is rewritten to /marketplace/h, which is a prerendered 404, so it gets a real 404 status.
export default clerkMiddleware(async (_auth, req) => {
  const m = SHARED.exec(req.nextUrl.pathname);
  if (!m) return;
  const exists = await sharedHarnessExists(m[1]);
  if (exists === false) return NextResponse.rewrite(new URL("/marketplace/h", req.url), { status: 404 });
});

export const config = {
  matcher: [
    // Skip Next internals, static files and the MCP endpoint (it authenticates with Hangar tokens, not Clerk).
    "/((?!_next|api/mcp$|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/api/((?!mcp$).*)",
  ],
};
