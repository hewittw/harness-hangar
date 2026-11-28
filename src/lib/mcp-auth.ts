/**
 * Who is calling the MCP server. Claude Code can sign in two ways, and both end at the same Clerk user id:
 *   - OAuth (the default): Claude Code opens the browser, the user signs in to Hangar with Clerk, and Claude Code
 *     sends a Clerk OAuth access token. Clerk checks it was issued for this MCP endpoint (its audience).
 *   - A Hangar token (`hk_…`, "Advanced: use a token instead" on /connect), looked up by its hash.
 *
 * This is the pure part, so it can be unit-tested: the two checks are passed in. A token that looks like
 * a Hangar token is only ever checked as one, and anything else only as an OAuth token, so one kind can
 * never pass as the other. A check that throws (database or Clerk outage) is not "invalid": the error
 * propagates and the route answers 503 instead of telling Claude Code to sign in again.
 */
import { looksLikeToken } from "./tokens";

export type McpCaller =
  | { kind: "token"; userId: string; tokenId: string }
  | { kind: "oauth"; userId: string; clientId: string };

export type McpAuthChecks = {
  /** Looks up a Hangar token. Null when it is unknown or revoked. */
  hangarToken: (token: string) => Promise<{ userId: string; tokenId: string } | null>;
  /** Verifies a Clerk OAuth access token for `resourceUrl` (signature, expiry, audience). Null when rejected. */
  oauthToken: (token: string, resourceUrl: string) => Promise<{ userId: string; clientId: string } | null>;
};

/** The bearer token from an Authorization header, or null. */
export function bearerToken(header: string | null): string | null {
  return header?.match(/^Bearer\s+(\S+)$/i)?.[1] ?? null;
}

/** The URL clients use for the MCP endpoint on this request's origin, so localhost and preview deployments work. */
export function mcpResourceUrl(requestUrl: string): string {
  return `${new URL(requestUrl).origin}/api/mcp`;
}

export async function resolveMcpCaller(token: string | null, resourceUrl: string, checks: McpAuthChecks): Promise<McpCaller | null> {
  if (!token) return null;
  if (token.startsWith("hk_")) {
    if (!looksLikeToken(token)) return null;
    const who = await checks.hangarToken(token);
    return who ? { kind: "token", userId: who.userId, tokenId: who.tokenId } : null;
  }
  // Clerk access tokens are JWTs, or opaque tokens starting with oat_. Anything else is rejected without asking Clerk.
  if (!looksLikeOAuthToken(token)) return null;
  const who = await checks.oauthToken(token, resourceUrl);
  if (!who?.userId) return null;
  return { kind: "oauth", userId: who.userId, clientId: who.clientId };
}

const JWT = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
export const looksLikeOAuthToken = (t: string) => t.length <= 8192 && (JWT.test(t) || /^oat_[A-Za-z0-9_-]+$/.test(t));

/** The subject the per-caller rate limit counts against: each Hangar token, or each signed-in user over OAuth. */
export function rateSubject(caller: McpCaller): string {
  return caller.kind === "token" ? caller.tokenId : `oauth:${caller.userId}`;
}

/** What Clerk's authenticateRequest answers for an OAuth access token (the fields this file reads). */
export type ClerkOAuthState =
  | { isAuthenticated: true; toAuth: () => { userId?: string | null; clientId?: string | null } }
  | { isAuthenticated: false; reason: string; message?: string | null };

/** Thrown when Clerk could not check a token at all (outage, bad key). The route answers 503, not 401. */
export class OAuthUnavailableError extends Error {}

// Reasons that mean "Clerk could not check the token", not "the token is bad" (same rule as @clerk/mcp-tools).
const UNAVAILABLE = new Set(["unexpected-error", "secret-key-invalid", "jwk-remote-failed-to-load"]);

/**
 * Reads Clerk's answer for an OAuth access token: the user and OAuth client on success, null for a token Clerk
 * rejected (bad signature, expired, wrong audience, revoked), and OAuthUnavailableError when Clerk was unreachable.
 */
export function fromClerkState(state: ClerkOAuthState): { userId: string; clientId: string } | null {
  if (state.isAuthenticated) {
    const auth = state.toAuth();
    return auth.userId ? { userId: auth.userId, clientId: auth.clientId ?? "" } : null;
  }
  const message = state.message ?? "";
  const status = Number(/status=(\d{3})\)$/.exec(message)?.[1] ?? NaN);
  const outage =
    (state.reason === "token-verification-failed" && message.startsWith("Error loading Clerk JWKS")) ||
    (UNAVAILABLE.has(state.reason) && (Number.isNaN(status) || status < 400 || status >= 500 || status === 401 || status === 429));
  if (outage) throw new OAuthUnavailableError(`${state.reason}: ${message}`);
  return null;
}

/**
 * The WWW-Authenticate challenge for a 401. `resource_metadata` tells Claude Code where to find the sign-in
 * server (RFC 9728), which is what makes it open the browser instead of failing.
 */
export function authChallenge(requestUrl: string, hadToken: boolean): string {
  const metadata = `resource_metadata="${new URL(requestUrl).origin}/.well-known/oauth-protected-resource/api/mcp"`;
  // RFC 6750 section 3.1: a request with no token gets no error code, only where to sign in.
  return hadToken ? `Bearer error="invalid_token", error_description="Sign in to Hangar again", ${metadata}` : `Bearer ${metadata}`;
}
