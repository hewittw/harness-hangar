import { describe, expect, it } from "vitest";
import { setupCta, setupState, setupStep, stepStatus } from "./setup";

describe("setupStep", () => {
  it("starts at step 1 with no token", () => {
    expect(setupStep({ hasToken: false, tokenUsed: false, installed: false })).toBe(1);
  });
  it("is step 2 once a token exists but has not been used", () => {
    expect(setupStep({ hasToken: true, tokenUsed: false, installed: false })).toBe(2);
  });
  it("is step 3 once the token has been used", () => {
    expect(setupStep({ hasToken: true, tokenUsed: true, installed: false })).toBe(3);
  });
  it("is done after the first install", () => {
    expect(setupStep({ hasToken: true, tokenUsed: true, installed: true })).toBe("done");
  });
  it("goes back to step 1 if every token was revoked, even after an install", () => {
    expect(setupStep({ hasToken: false, tokenUsed: false, installed: true })).toBe(1);
  });
  it("counts an OAuth sign-in as connected and used, with no token at all", () => {
    expect(setupStep({ hasToken: false, tokenUsed: false, oauthUsed: true, installed: false })).toBe(3);
    expect(setupStep({ hasToken: false, tokenUsed: false, oauthUsed: true, installed: true })).toBe("done");
  });
  it("counts an OAuth sign-in even when an unused token also exists", () => {
    expect(setupStep({ hasToken: true, tokenUsed: false, oauthUsed: true, installed: false })).toBe(3);
  });
});

describe("setupState", () => {
  it("derives the facts from rows", () => {
    expect(setupState([], 0)).toEqual({ step: 1, hasToken: false, tokenUsed: false, oauthUsed: false, installed: false });
    expect(setupState([{ last_used_at: null }], 0)).toEqual({ step: 2, hasToken: true, tokenUsed: false, oauthUsed: false, installed: false });
    expect(setupState([{ last_used_at: null }, { last_used_at: "2026-11-27T10:00:00Z" }], 0)).toMatchObject({ step: 3, tokenUsed: true });
    expect(setupState([{ last_used_at: "2026-11-27T10:00:00Z" }], 2)).toMatchObject({ step: "done", installed: true });
  });
  it("uses OAuth connections for steps 1 and 2", () => {
    expect(setupState([], 0, 1)).toEqual({ step: 3, hasToken: false, tokenUsed: false, oauthUsed: true, installed: false });
    expect(setupState([], 1, 2)).toMatchObject({ step: "done", oauthUsed: true });
    expect(setupState([{ last_used_at: null }], 0, 0)).toMatchObject({ step: 2, oauthUsed: false });
  });
});

describe("stepStatus", () => {
  it("marks earlier steps done, the current one open and later ones upcoming", () => {
    expect([1, 2, 3].map((n) => stepStatus(n as 1 | 2 | 3, 2))).toEqual(["done", "current", "upcoming"]);
    expect([1, 2, 3].map((n) => stepStatus(n as 1 | 2 | 3, 1))).toEqual(["current", "upcoming", "upcoming"]);
    expect([1, 2, 3].map((n) => stepStatus(n as 1 | 2 | 3, "done"))).toEqual(["done", "done", "done"]);
  });
});

describe("setupCta", () => {
  it("points at /welcome with the step number until setup is done", () => {
    expect(setupCta(1)).toEqual({ href: "/welcome", label: "Continue setup (step 1 of 3)" });
    expect(setupCta(3)).toEqual({ href: "/welcome", label: "Continue setup (step 3 of 3)" });
  });
  it("points at My harnesses when done", () => {
    expect(setupCta("done")).toEqual({ href: "/library", label: "Open My harnesses" });
  });
});
