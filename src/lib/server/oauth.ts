import "server-only";
import { clerkClient } from "@clerk/nextjs/server";
import { admin } from "./admin";
import { fromClerkState, type ClerkOAuthState } from "../mcp-auth";

/**
 * Verifies a Clerk OAuth access token for the MCP endpoint at `resourceUrl`: signature, expiry, and that its
 * audience (`aud`) is this endpoint, so a token issued for some other app can't be replayed here.
 * Null when Clerk rejects it; throws OAuthUnavailableError when Clerk can't be reached.
 */
export async function verifyOAuthToken(token: string, resourceUrl: string): Promise<{ userId: string; clientId: string } | null> {
  const clerk = await clerkClient();
  const state = await clerk.authenticateRequest(new Request(resourceUrl, { headers: { authorization: `Bearer ${token}` } }), {
    acceptsToken: "oauth_token",
    audience: resourceUrl,
  });
  return fromClerkState(state as unknown as ClerkOAuthState);
}

/**
 * Records that this user called Hangar over OAuth (drives steps 1 and 2 of the setup guide, like
 * api_tokens.last_used_at does for Hangar tokens). Best effort: it never throws; the route runs it in after().
 */
export async function touchOAuth(userId: string, clientId: string): Promise<void> {
  try {
    const { error } = await admin()
      .from("oauth_connections")
      .upsert({ user_id: userId, client_id: clientId, last_used_at: new Date().toISOString() }, { onConflict: "user_id,client_id" });
    if (error) console.error("touch oauth", error);
  } catch (e) {
    console.error("touch oauth", e);
  }
}
