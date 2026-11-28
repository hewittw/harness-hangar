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

/** Thrown when Clerk could not check a token at all (outage, network error, bad key). The route answers 503, not 401. */
export class OAuthUnavailableError extends Error {}

/**
 * Clerk's messages for a token it checked and turned down (for JWT access tokens every failed check has the reason
 * token-verification-failed, so the message says which one). Only these count as "invalid token"; see fromClerkState.
 */
const REJECTED_MESSAGES = [
  /JWT is expired/i, // expired
  /JWT cannot be used prior to not before/i,
  /issued at date claim \(iat\) is in the future/i,
  /JWT signature is invalid/i, // signature
  /Error verifying JWT signature/i,
  /audience/i, // "OAuth audience mismatch", "Invalid JWT audience claim", "Invalid OAuth audience claim"
  /Invalid JWT issuer claim/i, // issuer
  /Invalid JWT Authorized party claim/i,
  /Unable to find a signing key in JWKS that matches the kid/i, // kid not found
  /Invalid JWT type/i, // wrong token type
  /Invalid JWT algorithm/i,
  /Invalid JWT form/i, // malformed
  /Invalid JWT (expiry date|not before date|issued at date) claim/i,
  /Subject claim \(sub\) is required/i,
];

/**
 * Reads Clerk's answer for an OAuth access token: the user and OAuth client on success, null for a token Clerk
 * checked and rejected, and OAuthUnavailableError for anything else.
 *
 * Fail safe toward "try again": only known rejections are a 401, because a 401 makes Claude Code throw away a
 * perfectly good sign-in and ask the user to sign in again. Network errors ("fetch failed"), Clerk 5xx and 429,
 * a JWKS that won't load, a bad secret key, or a reason this code doesn't know are all a 503.
 *   - token-type-mismatch: not an OAuth access token (a session token, an API key).
 *   - token-invalid: Clerk's API says the opaque token doesn't exist (revoked or made up).
 *   - token-verification-failed with a message in REJECTED_MESSAGES: expired, signature, audience, issuer, kid, form.
 *   - unexpected-error with a 4xx status other than 401/408/429: Clerk's API refused the token itself.
 */
export function fromClerkState(state: ClerkOAuthState): { userId: string; clientId: string } | null {
  if (state.isAuthenticated) {
    const auth = state.toAuth();
    return auth.userId ? { userId: auth.userId, clientId: auth.clientId ?? "" } : null;
  }
  const message = state.message ?? "";
  const status = Number(/status=(\d{3})\)$/.exec(message)?.[1] ?? NaN);
  const rejected =
    state.reason === "token-type-mismatch" ||
    state.reason === "token-invalid" ||
    (state.reason === "token-verification-failed" && REJECTED_MESSAGES.some((re) => re.test(message))) ||
    (state.reason === "unexpected-error" && status >= 400 && status < 500 && ![401, 408, 429].includes(status));
  if (rejected) return null;
  throw new OAuthUnavailableError(`${state.reason}: ${message}`);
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
