/**
 * The two notices on My harnesses and the harness page:
 * - "New: review what was saved" while a harness Claude saved over MCP hasn't been reviewed
 *   (reviewed_at is null; see the harness_reviewed_at migration).
 * - "Updated since you installed it" when the harness changed after the latest install
 *   (harness_installs.harness_version is the harness's updated_at at install time).
 */
export type HarnessNotice = { needsReview: boolean; updatedSinceInstall: boolean };

export function noticeFor(h: { updated_at: string; reviewed_at: string | null | undefined }, latestInstalledVersion: string | null | undefined): HarnessNotice {
  return {
    // undefined means the column wasn't read: never badge on missing data.
    needsReview: h.reviewed_at === null,
    updatedSinceInstall: Boolean(latestInstalledVersion) && Date.parse(h.updated_at) > Date.parse(latestInstalledVersion!),
  };
}

/** The newest installed version per harness, from harness_installs rows. */
export function latestVersions(rows: { harness_id: string; harness_version: string }[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const r of rows) {
    const prev = out.get(r.harness_id);
    if (!prev || Date.parse(r.harness_version) > Date.parse(prev)) out.set(r.harness_id, r.harness_version);
  }
  return out;
}
