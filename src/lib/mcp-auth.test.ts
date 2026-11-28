import { describe, expect, it, vi } from "vitest";
import {
  OAuthUnavailableError,
  authChallenge,
  bearerToken,
  fromClerkState,
  looksLikeOAuthToken,
  mcpResourceUrl,
  rateSubject,
  resolveMcpCaller,
  type McpAuthChecks,
} from "./mcp-auth";

const HK = "hk_" + "a".repeat(32);
const JWT = "eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1c2VyXzEifQ.c2ln";
const RESOURCE = "https://hangar.example/api/mcp";

function checks(over: Partial<McpAuthChecks> = {}): McpAuthChecks {
  return {
    hangarToken: vi.fn(async (t: string) => (t === HK ? { userId: "user_1", tokenId: "tok_1" } : null)),
    oauthToken: vi.fn(async (t: string, aud: string) => (t === JWT && aud === RESOURCE ? { userId: "user_1", clientId: "client_1" } : null)),
    ...over,
  };
}

describe("resolveMcpCaller", () => {
  it("accepts a valid hk_ token and only checks it as a Hangar token", async () => {
    const c = checks();
    expect(await resolveMcpCaller(HK, RESOURCE, c)).toEqual({ kind: "token", userId: "user_1", tokenId: "tok_1" });
    expect(c.oauthToken).not.toHaveBeenCalled();
  });

  it("accepts a valid OAuth access token for this endpoint and maps it to the same user", async () => {
    const c = checks();
    expect(await resolveMcpCaller(JWT, RESOURCE, c)).toEqual({ kind: "oauth", userId: "user_1", clientId: "client_1" });
    expect(c.hangarToken).not.toHaveBeenCalled();
    expect(c.oauthToken).toHaveBeenCalledWith(JWT, RESOURCE);
  });

  it("rejects an OAuth token issued for another endpoint (wrong audience)", async () => {
    expect(await resolveMcpCaller(JWT, "https://other.example/api/mcp", checks())).toBeNull();
  });

  it("rejects missing, unknown, revoked and malformed tokens", async () => {
    const c = checks();
    expect(await resolveMcpCaller(null, RESOURCE, c)).toBeNull();
    expect(await resolveMcpCaller("hk_" + "b".repeat(32), RESOURCE, c)).toBeNull(); // unknown or revoked
    expect(await resolveMcpCaller("hk_short", RESOURCE, c)).toBeNull(); // malformed: never reaches the database
    expect(await resolveMcpCaller("not-a-token", RESOURCE, c)).toBeNull(); // neither kind: never reaches Clerk
    expect(c.hangarToken).toHaveBeenCalledTimes(1);
    expect(c.oauthToken).not.toHaveBeenCalled();
  });

  it("never treats a malformed hk_ token as an OAuth token", async () => {
    const c = checks();
    expect(await resolveMcpCaller("hk_a.b.c", RESOURCE, c)).toBeNull();
    expect(c.oauthToken).not.toHaveBeenCalled();
  });

  it("rejects an expired OAuth token (Clerk says no)", async () => {
    const c = checks({
      oauthToken: async () =>
        fromClerkState({ isAuthenticated: false, reason: "token-verification-failed", message: "JWT is expired. (code=token-verification-failed, status=n/a)" }),
    });
    expect(await resolveMcpCaller(JWT, RESOURCE, c)).toBeNull();
  });

  it("lets an outage propagate instead of calling it invalid", async () => {
    const down = checks({ hangarToken: async () => Promise.reject(new Error("db down")) });
    await expect(resolveMcpCaller(HK, RESOURCE, down)).rejects.toThrow("db down");
    const clerkDown = checks({ oauthToken: async () => fromClerkState({ isAuthenticated: false, reason: "unexpected-error", message: "fetch failed" }) });
    await expect(resolveMcpCaller(JWT, RESOURCE, clerkDown)).rejects.toBeInstanceOf(OAuthUnavailableError);
  });
});

describe("fromClerkState", () => {
  it("returns the user and client for a verified token", () => {
    expect(fromClerkState({ isAuthenticated: true, toAuth: () => ({ userId: "user_1", clientId: "c" }) })).toEqual({ userId: "user_1", clientId: "c" });
    expect(fromClerkState({ isAuthenticated: true, toAuth: () => ({ userId: "user_1" }) })).toEqual({ userId: "user_1", clientId: "" });
    expect(fromClerkState({ isAuthenticated: true, toAuth: () => ({ userId: null }) })).toBeNull();
  });
  // Messages as Clerk's MachineTokenVerificationError.getFullMessage() formats them.
  const failed = (message: string, status = "n/a") => ({
    isAuthenticated: false as const,
    reason: "token-verification-failed",
    message: `${message} (code=token-verification-failed, status=${status})`,
  });

  it.each([
    ["expired", "JWT is expired. Expiry date: Sat, 28 Nov 2026 10:00:00 GMT, Current date: Sat, 28 Nov 2026 11:00:00 GMT."],
    ["not yet valid", "JWT cannot be used prior to not before date claim (nbf). Not before date: x; Current date: y;"],
    ["issued in the future", "JWT issued at date claim (iat) is in the future. Issued at date: x; Current date: y;"],
    ["bad signature", "JWT signature is invalid."],
    ["signature check error", "Error verifying JWT signature. bad key"],
    ["wrong audience", 'OAuth audience mismatch. Verification expected audience ["https://a/api/mcp"], but incoming token has aud "https://b/api/mcp".'],
    ["no audience", "Invalid OAuth audience claim (aud) undefined. Expected a non-empty string or a non-empty array of non-empty strings."],
    ["wrong issuer", 'Invalid JWT issuer claim (iss) "https://evil". Expected "https://clerk".'],
    ["kid not found", "Unable to find a signing key in JWKS that matches the kid='ins_x' of the provided session token."],
    ["wrong token type", 'Invalid JWT type "JWT". Expected "at+jwt, application/at+jwt".'],
    ["wrong algorithm", 'Invalid JWT algorithm "HS256". Supported: RS256.'],
    ["malformed", "Invalid JWT form. A JWT consists of three parts separated by dots."],
    ["undecodable", "Invalid JWT form. The header, payload, or signature could not be decoded."],
  ])("treats a known rejection as an invalid token (401): %s", (_, message) => {
    expect(fromClerkState(failed(message))).toBeNull();
  });

  it("treats other known rejections as invalid (401): wrong token kind, unknown opaque token, Clerk 4xx about the token", () => {
    expect(fromClerkState({ isAuthenticated: false, reason: "token-type-mismatch", message: "" })).toBeNull();
    expect(fromClerkState({ isAuthenticated: false, reason: "token-invalid", message: "OAuth token not found (code=token-invalid, status=404)" })).toBeNull();
    expect(fromClerkState({ isAuthenticated: false, reason: "unexpected-error", message: "Unexpected error (code=unexpected-error, status=400)" })).toBeNull();
  });

  it.each([
    ["network error (Clerk unreachable)", failed("fetch failed")],
    ["connection refused", failed("connect ECONNREFUSED 127.0.0.1:9")],
    ["JWKS answered with an error", failed("Error loading Clerk JWKS from https://api.clerk.com/v1/jwks with code=502")],
    ["JWKS failed to load", { isAuthenticated: false as const, reason: "jwk-remote-failed-to-load", message: "Failed to load JWKS from Clerk Backend or Frontend API." }],
    ["Clerk 5xx", { isAuthenticated: false as const, reason: "unexpected-error", message: "Unexpected error (code=unexpected-error, status=503)" }],
    ["Clerk 500", { isAuthenticated: false as const, reason: "unexpected-error", message: "Unexpected error (code=unexpected-error, status=500)" }],
    ["Clerk rate limit", { isAuthenticated: false as const, reason: "unexpected-error", message: "Unexpected error (code=unexpected-error, status=429)" }],
    ["no response at all", { isAuthenticated: false as const, reason: "unexpected-error", message: "Unexpected error (code=unexpected-error, status=n/a)" }],
    ["bad secret key", { isAuthenticated: false as const, reason: "secret-key-invalid", message: "Invalid secret key (code=secret-key-invalid, status=401)" }],
    ["JWK could not be resolved", failed("Failed to resolve JWK during verification.")],
    ["a reason this code doesn't know", { isAuthenticated: false as const, reason: "something-new", message: "" }],
    ["an empty message", failed("")],
  ])("treats anything else as unavailable (503): %s", (_, state) => {
    expect(() => fromClerkState(state)).toThrow(OAuthUnavailableError);
  });

  it("a network error during the OAuth check propagates out of resolveMcpCaller (the route answers 503)", async () => {
    const c = checks({ oauthToken: async () => fromClerkState(failed("fetch failed")) });
    await expect(resolveMcpCaller(JWT, RESOURCE, c)).rejects.toBeInstanceOf(OAuthUnavailableError);
  });
});

describe("helpers", () => {
  it("reads the bearer token", () => {
    expect(bearerToken(`Bearer ${HK}`)).toBe(HK);
    expect(bearerToken(`bearer ${JWT}`)).toBe(JWT);
    expect(bearerToken("Basic abc")).toBeNull();
    expect(bearerToken(null)).toBeNull();
  });
  it("builds the resource URL from the request origin", () => {
    expect(mcpResourceUrl("http://localhost:3135/api/mcp")).toBe("http://localhost:3135/api/mcp");
    expect(mcpResourceUrl("https://hangar-git-x.vercel.app/api/mcp?x=1")).toBe("https://hangar-git-x.vercel.app/api/mcp");
  });
  it("points the 401 challenge at the protected resource metadata", () => {
    expect(authChallenge("https://h.example/api/mcp", false)).toBe(
      'Bearer resource_metadata="https://h.example/.well-known/oauth-protected-resource/api/mcp"',
    );
    expect(authChallenge("https://h.example/api/mcp", true)).toContain('error="invalid_token"');
  });
  it("recognises OAuth token shapes", () => {
    expect(looksLikeOAuthToken(JWT)).toBe(true);
    expect(looksLikeOAuthToken("oat_abc123")).toBe(true);
    expect(looksLikeOAuthToken(HK)).toBe(false);
    expect(looksLikeOAuthToken("a.b")).toBe(false);
  });
  it("rate-limits per Hangar token, or per user over OAuth", () => {
    expect(rateSubject({ kind: "token", userId: "u", tokenId: "t" })).toBe("t");
    expect(rateSubject({ kind: "oauth", userId: "u", clientId: "c" })).toBe("oauth:u");
  });
});
