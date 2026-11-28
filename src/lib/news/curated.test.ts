import { describe, expect, it } from "vitest";
import newsData from "@/data/news.json";
import { getCatalogEntry } from "../marketplace/catalog";
import { formatNewsDate, getCuratedNews, newsFileSchema, newsItemSchema, sourceLabel } from "./curated";

const raw = newsData as { verified_at: string; items: { title?: string; marketplace_slug?: string | null }[] };

describe("src/data/news.json", () => {
  it("matches the schema", () => {
    const r = newsFileSchema.safeParse(newsData);
    expect(r.success, r.success ? "" : r.error.message).toBe(true);
  });

  it("has 10 to 20 items", () => {
    expect(raw.items.length).toBeGreaterThanOrEqual(10);
    expect(raw.items.length).toBeLessThanOrEqual(20);
  });

  it("every marketplace_slug exists in the Marketplace catalog", () => {
    for (const item of raw.items) {
      if (item.marketplace_slug == null) continue;
      expect(getCatalogEntry(item.marketplace_slug), `${item.title}: ${item.marketplace_slug}`).toBeDefined();
    }
  });

  it("every URL is https", () => {
    for (const item of getCuratedNews().items) {
      expect(new URL(item.source_url).protocol, item.title).toBe("https:");
    }
  });

  it("no date is in the future or after the verified date", () => {
    const { verifiedAt, items } = getCuratedNews();
    expect(verifiedAt <= new Date().toISOString().slice(0, 10)).toBe(true);
    for (const item of items) expect(item.date <= verifiedAt, `${item.title}: ${item.date}`).toBe(true);
  });

  it("has no duplicate titles or sources", () => {
    const { items } = getCuratedNews();
    expect(new Set(items.map((i) => i.title)).size).toBe(items.length);
    expect(new Set(items.map((i) => i.source_url)).size).toBe(items.length);
  });

  it("at least a few items link to the Marketplace", () => {
    expect(getCuratedNews().items.filter((i) => i.entry).length).toBeGreaterThanOrEqual(3);
  });
});

describe("getCuratedNews", () => {
  it("sorts newest first and joins Marketplace entries", () => {
    const { items } = getCuratedNews();
    for (let i = 1; i < items.length; i++) expect(items[i - 1].date >= items[i].date).toBe(true);
    for (const item of items) expect(item.entry?.slug ?? null).toBe(item.marketplace_slug);
  });
});

describe("newsItemSchema", () => {
  const good = {
    title: "A thing",
    date: "2026-11-01",
    summary: "It does a thing.",
    source_url: "https://example.com",
    kind: "feature",
    marketplace_slug: null,
  };

  it("accepts a good item", () => {
    expect(newsItemSchema.safeParse(good).success).toBe(true);
  });

  it("rejects http URLs, impossible dates, unknown kinds and extra fields", () => {
    expect(newsItemSchema.safeParse({ ...good, source_url: "http://example.com" }).success).toBe(false);
    expect(newsItemSchema.safeParse({ ...good, date: "2026-02-30" }).success).toBe(false);
    expect(newsItemSchema.safeParse({ ...good, date: "Nov 1" }).success).toBe(false);
    expect(newsItemSchema.safeParse({ ...good, kind: "rumor" }).success).toBe(false);
    expect(newsItemSchema.safeParse({ ...good, extra: 1 }).success).toBe(false);
  });
});

describe("helpers", () => {
  it("sourceLabel shows the site name", () => {
    expect(sourceLabel("https://www.anthropic.com/news/x")).toBe("anthropic.com");
    expect(sourceLabel("https://github.com/a/b")).toBe("github.com");
  });

  it("formatNewsDate is stable across time zones", () => {
    expect(formatNewsDate("2026-11-20")).toBe("Nov 20, 2026");
    expect(formatNewsDate("2026-01-01")).toBe("Jan 1, 2026");
  });
});
