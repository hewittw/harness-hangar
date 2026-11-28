import { describe, expect, it } from "vitest";
import { installedVersion, latestVersions, noticeFor } from "./notices";

describe("noticeFor", () => {
  it("asks for a review only when reviewed_at is null", () => {
    expect(noticeFor({ updated_at: "2026-11-28T00:00:00Z", reviewed_at: null }, null).needsReview).toBe(true);
    expect(noticeFor({ updated_at: "2026-11-28T00:00:00Z", reviewed_at: "2026-11-28T00:00:00Z" }, null).needsReview).toBe(false);
    expect(noticeFor({ updated_at: "2026-11-28T00:00:00Z", reviewed_at: undefined }, null).needsReview).toBe(false);
  });
  it("says updated only when the harness is newer than the latest install", () => {
    const h = { updated_at: "2026-11-28T10:00:00.123456+00:00", reviewed_at: "x" };
    expect(noticeFor(h, null).updatedSinceInstall).toBe(false);
    expect(noticeFor(h, "2026-11-28T10:00:00.123456+00:00").updatedSinceInstall).toBe(false);
    expect(noticeFor(h, "2026-11-27T10:00:00+00:00").updatedSinceInstall).toBe(true);
  });
});

describe("latestVersions", () => {
  it("keeps the newest version per harness", () => {
    const m = latestVersions([
      { harness_id: "a", harness_version: "2026-11-01T00:00:00Z" },
      { harness_id: "a", harness_version: "2026-11-03T00:00:00Z" },
      { harness_id: "a", harness_version: "2026-11-02T00:00:00Z" },
      { harness_id: "b", harness_version: "2026-11-01T00:00:00Z" },
    ]);
    expect(Object.fromEntries(m)).toEqual({ a: "2026-11-03T00:00:00Z", b: "2026-11-01T00:00:00Z" });
  });
});

describe("installedVersion", () => {
  const current = "2026-11-28T10:00:00.000Z";
  it("records the version get_harness sent", () => {
    expect(installedVersion("2026-11-28T09:00:00Z", current)).toBe("2026-11-28T09:00:00.000Z");
    expect(installedVersion("2026-11-28T10:00:00+00:00", "2026-11-28T10:00:00.000123+00:00")).toBe("2026-11-28T10:00:00.000123+00:00");
  });
  it("falls back to the current version when the sent one is missing, not a date, or newer", () => {
    expect(installedVersion(undefined, current)).toBe(current);
    expect(installedVersion("yesterday-ish", current)).toBe(current);
    expect(installedVersion("2026-12-01T00:00:00Z", current)).toBe(current);
  });
  it("an install recorded with an older version still shows the update notice", () => {
    const v = installedVersion("2026-11-28T09:00:00Z", current);
    expect(noticeFor({ updated_at: current, reviewed_at: current }, v).updatedSinceInstall).toBe(true);
    expect(noticeFor({ updated_at: current, reviewed_at: current }, installedVersion(current, current)).updatedSinceInstall).toBe(false);
  });
});
