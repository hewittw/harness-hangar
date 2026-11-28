import Link from "next/link";
import { Suspense } from "react";
import { NewsCard } from "@/components/news/news-card";
import { ReleaseCard } from "@/components/news/release-card";
import { ExternalIcon } from "@/components/news/icons";
import { CHANGELOG_PAGE_URL } from "@/lib/news/changelog";
import { formatNewsDate, getCuratedNews } from "@/lib/news/curated";
import { getLatestChangelog } from "@/lib/news/latest-changelog";

export const metadata = {
  title: "What's new · Hangar",
  description: "New Claude Code features, skills and tools that could make your setup better, plus the latest Claude Code updates in plain words.",
};

export default function NewsPage() {
  const { verifiedAt, items } = getCuratedNews();

  return (
    <main className="mx-auto max-w-[1240px] px-5 pb-24 pt-32 sm:px-8 sm:pt-32">
      {/* ================= header ================= */}
      <div className="flex items-center gap-3">
        <span className="ds-pulse" aria-hidden />
        <span className="ds-label !text-ink-2">What&apos;s new</span>
      </div>
      <h1 className="ds-h1 mt-5 max-w-[18ch]">News that could improve your harness</h1>
      <p className="ds-lead mt-5 max-w-[62ch] !text-[clamp(17px,1.8vw,21px)]">
        Claude Code is an AI helper that works in your terminal, and it changes almost every week. Your{" "}
        <span className="font-semibold text-ink">harness</span> is your whole Claude Code setup: the rules, skills, tools and safety
        settings that make Claude work your way. This page picks out what&apos;s worth adding to it.
      </p>

      {/* ================= curated ================= */}
      <section aria-labelledby="worth-adding" className="mt-14 sm:mt-20">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <h2 id="worth-adding" className="ds-h2">
              Worth adding
            </h2>
            <p className="ds-small mt-2 max-w-[60ch]">
              New features, skills and tools we checked at the source. When something is in the{" "}
              <Link href="/marketplace" className="font-medium text-ink underline decoration-hairline-2 underline-offset-2 hover:decoration-accent">
                Marketplace
              </Link>
              , you can add it from there.
            </p>
          </div>
          <p className="ds-label shrink-0">Checked {formatNewsDate(verifiedAt)}</p>
        </div>
        <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item, i) => (
            <li key={item.source_url}>
              <NewsCard item={item} index={i} />
            </li>
          ))}
        </ul>
      </section>

      {/* ================= live changelog ================= */}
      <Suspense fallback={<UpdatesSkeleton />}>
        <LatestUpdates />
      </Suspense>
    </main>
  );
}

/** The latest Claude Code versions, from the official changelog. Renders nothing if it couldn't be downloaded. */
async function LatestUpdates() {
  const latest = await getLatestChangelog();
  if (!latest) return null;
  return (
    <section aria-labelledby="latest-updates" className="mt-20 sm:mt-28">
      <UpdatesHeader checkedAt={formatNewsDate(latest.checkedAt.slice(0, 10))} />
      <ul className="mt-8 grid items-start gap-5 lg:grid-cols-2">
        {latest.releases.map((r, i) => (
          <li key={r.version}>
            <ReleaseCard release={r} latest={i === 0} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function UpdatesHeader({ checkedAt }: { checkedAt?: string }) {
  return (
    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
      <div>
        <h2 id="latest-updates" className="ds-h2">
          Latest Claude Code updates
        </h2>
        <p className="ds-small mt-2 max-w-[62ch]">
          The last ten versions, straight from the{" "}
          <a
            href={CHANGELOG_PAGE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-0.5 font-medium text-ink underline decoration-hairline-2 underline-offset-2 hover:decoration-accent"
          >
            official list of changes
            <ExternalIcon />
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
          . Claude Code usually updates itself; run <code className="ds-mono text-ink">claude --version</code> to see which one you
          have.
        </p>
      </div>
      {checkedAt && <p className="ds-label shrink-0">Updated {checkedAt}</p>}
    </div>
  );
}

const bar = "animate-pulse rounded-full bg-sunken motion-reduce:animate-none";

function UpdatesSkeleton() {
  return (
    <section aria-busy="true" aria-label="Loading the latest Claude Code updates" className="mt-20 sm:mt-28">
      <div className={`${bar} h-8 w-72`} />
      <div className={`${bar} mt-4 h-4 w-[min(520px,90%)]`} />
      <ul className="mt-8 grid items-start gap-5 lg:grid-cols-2">
        {[0, 1].map((i) => (
          <li key={i} className="ds-card flex flex-col gap-4 p-6 sm:p-7">
            <div className={`${bar} h-6 w-40`} />
            <div className="flex gap-2">
              <div className={`${bar} h-[26px] w-24`} />
              <div className={`${bar} h-[26px] w-28`} />
            </div>
            <div className="h-16 animate-pulse rounded-ds-md bg-sunken motion-reduce:animate-none" />
            {[0, 1, 2].map((j) => (
              <div key={j} className={`${bar} h-3.5 w-[min(440px,92%)]`} />
            ))}
          </li>
        ))}
      </ul>
    </section>
  );
}
