import "server-only";
import { generateProtectedResourceMetadata, metadataCorsHeaders } from "@clerk/mcp-tools/server";
import { mcpResourceUrl } from "../mcp-auth";

/**
 * RFC 9728 protected resource metadata for the MCP endpoint: "this is Hangar's MCP server, and Clerk signs people
 * in for it". Claude Code reads it after the endpoint answers 401, then opens the browser to Clerk.
 * The resource is built from the request's origin, so localhost and preview deployments each describe themselves.
 */
export function protectedResourceMetadata(req: Request): Response {
  const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  if (!publishableKey) return Response.json({ error: "server_error" }, { status: 500, headers: metadataCorsHeaders });
  const body = generateProtectedResourceMetadata({
    resourceUrl: mcpResourceUrl(req.url),
    publishableKey,
    properties: { resource_name: "Hangar", scopes_supported: ["profile", "email", "offline_access"] },
  });
  return Response.json(body, { headers: { ...metadataCorsHeaders, "Cache-Control": "public, max-age=300" } });
}

export const metadataOptions = () => new Response(null, { status: 204, headers: metadataCorsHeaders });
