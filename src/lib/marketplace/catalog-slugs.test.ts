import { describe, expect, it } from "vitest";
import { getCatalog } from "./catalog";
import { RESERVED_MARKETPLACE_SEGMENTS, isCatalogSlug } from "./catalog-slugs";

describe("catalog slugs (for the proxy's 404 check)", () => {
  it("knows every catalog entry", () => {
    for (const e of getCatalog()) expect(isCatalogSlug(e.slug)).toBe(true);
  });

  it("rejects unknown and junk slugs", () => {
    for (const s of ["nope-not-real", "", "h", "missing", "ANTHROPIC-DOCX", "anthropic-docx%20", "../library"]) expect(isCatalogSlug(s)).toBe(false);
  });

  it("no catalog slug collides with a /marketplace route of its own", () => {
    for (const r of RESERVED_MARKETPLACE_SEGMENTS) expect(getCatalog().some((e) => e.slug === r)).toBe(false);
  });
});
