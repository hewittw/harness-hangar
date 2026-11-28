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
    const c = checks({ oauthToken: async () => fromClerkState({ isAuthenticated: false, reason: "token-verification-failed", message: "JWT is expired." }) });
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
  it("returns null for rejected tokens: bad signature, expired, wrong audience, not found", () => {
    for (const message of ["JWT signature is invalid.", "JWT is expired.", 'OAuth audience mismatch. Verification expected audience ["x"]']) {
      expect(fromClerkState({ isAuthenticated: false, reason: "token-verification-failed", message })).toBeNull();
    }
    expect(fromClerkState({ isAuthenticated: false, reason: "token-invalid", message: "OAuth token not found" })).toBeNull();
    expect(fromClerkState({ isAuthenticated: false, reason: "unexpected-error", message: "x (code=not_found, status=404)" })).toBeNull();
  });
  it("throws when Clerk could not check the token", () => {
    expect(() => fromClerkState({ isAuthenticated: false, reason: "unexpected-error", message: "x (code=y, status=503)" })).toThrow(OAuthUnavailableError);
    expect(() => fromClerkState({ isAuthenticated: false, reason: "jwk-remote-failed-to-load", message: "" })).toThrow(OAuthUnavailableError);
    expect(() => fromClerkState({ isAuthenticated: false, reason: "token-verification-failed", message: "Error loading Clerk JWKS from x" })).toThrow(
      OAuthUnavailableError,
    );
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
