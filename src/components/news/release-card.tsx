import {
  CHANGELOG_PAGE_URL,
  countChanges,
  splitHighlights,
  versionAnchor,
  type Bullet,
  type Release,
} from "@/lib/news/changelog";
import { harnessImpact, mentionsArea } from "@/lib/news/harness-impact";
import { ChevronIcon, ExternalIcon, SparkIcon } from "./icons";
import { RichText } from "./rich-text";

/** How many of the remaining changes to list when a card is opened; the rest are a link away. */
const MORE_LIMIT = 10;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function BulletList({ bullets, className = "" }: { bullets: Bullet[]; className?: string }) {
  return (
    <ul className={`flex flex-col gap-2 ${className}`}>
      {bullets.map((b, i) => (
        <li key={i} className="relative pl-4 text-[14.5px] leading-[1.55] text-ink-2 [overflow-wrap:anywhere]">
          <span className="absolute left-0 top-[0.62em] h-1.5 w-1.5 rounded-full bg-hairline-2" aria-hidden />
          <RichText segments={b.segments} />
          {b.children.length > 0 && <BulletList bullets={b.children} className="mt-2" />}
        </li>
      ))}
    </ul>
  );
}

/** One Claude Code version: counts, what it means for a harness, the highlights and the rest on demand. */
export function ReleaseCard({ release, latest }: { release: Release; latest?: boolean }) {
  const counts = countChanges(release);
  const impact = harnessImpact(release);
  // Show the bullets the impact line talks about first, so "the new items below" are in view.
  const { highlights, rest } = splitHighlights(release, 5, (b) => !!impact && mentionsArea(b, impact.areas));
  const shown = rest.slice(0, MORE_LIMIT);
  const hidden = rest.length - shown.length;
  const href = `${CHANGELOG_PAGE_URL}#${versionAnchor(release.version)}`;
  const titleId = `release-${versionAnchor(release.version)}`;

  return (
    <article aria-labelledby={titleId} className="ds-card flex flex-col gap-4 p-6 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id={titleId} className="ds-h3">
          Version <span className="font-[family-name:var(--font-code)] text-[0.92em] tracking-normal">{release.version}</span>
        </h3>
        {latest && (
          <span className="ds-chip ds-chip-accent">
            <span className="ds-dot" aria-hidden />
            Latest
          </span>
        )}
      </div>

      <ul className="flex flex-wrap gap-2" aria-label="Kinds of changes">
        {counts.new > 0 && <li className="ds-chip ds-chip-ok">{plural(counts.new, "new thing")}</li>}
        {counts.improved > 0 && <li className="ds-chip">{plural(counts.improved, "improvement")}</li>}
        {counts.fixed > 0 && <li className="ds-chip">{plural(counts.fixed, "fix", "fixes")}</li>}
        {counts.other > 0 && <li className="ds-chip">{plural(counts.other, "other change")}</li>}
      </ul>

      {impact && (
        <div className="flex gap-3 rounded-ds-md border border-hairline bg-sunken p-4">
          <span className="mt-0.5 shrink-0 text-accent">
            <SparkIcon />
          </span>
          <p className="text-[14.5px] leading-[1.5] text-ink">
            <span className="font-semibold">What this means for your harness: </span>
            <span className="text-ink-2">{impact.line}</span>
          </p>
        </div>
      )}

      {highlights.length > 0 && (
        <div>
          <p className="ds-label">Highlights</p>
          <BulletList bullets={highlights} className="mt-3" />
        </div>
      )}

      {rest.length > 0 && (
        <details className="group border-t border-hairline pt-3">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 py-1 text-[14px] font-semibold text-ink-2 hover:text-ink [&::-webkit-details-marker]:hidden">
            <ChevronIcon className="transition-transform duration-200 group-open:rotate-90 motion-reduce:transition-none" />
            <span className="group-open:hidden">Show {plural(rest.length, "more change")}</span>
            <span className="hidden group-open:inline">Hide the other changes</span>
          </summary>
          <BulletList bullets={shown} className="mt-3" />
          {hidden > 0 && <p className="ds-small mt-3">…and {plural(hidden, "more change")} in the full list.</p>}
        </details>
      )}

      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-auto inline-flex items-center gap-1 self-start py-1 text-[13.5px] font-medium text-ink-2 no-underline transition-colors hover:text-ink"
      >
        Read every change in {release.version} on GitHub
        <ExternalIcon />
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
    </article>
  );
}
