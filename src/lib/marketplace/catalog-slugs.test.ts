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

  it("rejects dotted names, so file-like junk (/marketplace/x.png) is a 404 too", () => {
    for (const s of ["x.png", "anthropic-docx.png", "a.js", "foo.css", "bar.svg", "icon.ico", "f.zip", "d.csv", ".", ".."]) expect(isCatalogSlug(s)).toBe(false);
  });

  it("every catalog slug has the dot-free shape the proxy relies on", () => {
    for (const e of getCatalog()) expect(e.slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
  });

  it("no catalog slug collides with a /marketplace route of its own", () => {
    for (const r of RESERVED_MARKETPLACE_SEGMENTS) expect(getCatalog().some((e) => e.slug === r)).toBe(false);
  });
});
