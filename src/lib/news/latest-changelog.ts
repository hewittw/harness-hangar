import "server-only";
import { cacheLife } from "next/cache";
import { loadChangelog, type Release } from "./changelog";

const HOUR = 60 * 60;

export type LatestChangelog = { releases: Release[]; checkedAt: string } | null;

/**
 * The latest Claude Code releases, cached on the server for about 6 hours.
 *
 * A failed download (offline build, GitHub down) returns null and is cached only briefly,
 * so the page shows the curated section alone and tries again a few minutes later instead
 * of keeping the gap for 6 hours. It never throws, so it can't fail the build.
 */
export async function getLatestChangelog(): Promise<LatestChangelog> {
  "use cache";
  const releases = await loadChangelog();
  if (!releases) {
    // Short, but at least 5 minutes so the result can still be prerendered.
    cacheLife({ stale: 60, revalidate: 5 * 60, expire: HOUR });
    return null;
  }
  cacheLife({ stale: 5 * 60, revalidate: 6 * HOUR, expire: 24 * HOUR });
  return { releases, checkedAt: new Date().toISOString() };
}
