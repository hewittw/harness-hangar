import Link from "next/link";
import { Suspense } from "react";
import { getCollections, CATALOG_VERIFIED_AT } from "@/lib/marketplace/catalog";
import { allMarketplaceItems, marketplaceSearch } from "@/lib/marketplace/providers";
import { MAX_QUERY, filterToQuery, parseKindParam } from "@/lib/marketplace/kinds";
import { MarketplaceFeed, type CollectionChip } from "@/components/marketplace/feed";
import { SkeletonCard } from "@/components/marketplace/card";
import { SparkIcon } from "@/components/marketplace/glyphs";

export const metadata = {
  title: "Marketplace · Hangar",
  description: "Find real add-ons for Claude Code: skills, MCP tools, subagents, plugins, hooks and full setups. Save the ones you like or add them to a harness.",
};

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

function collectionChips(): CollectionChip[] {
  return getCollections().map((c) => ({ id: c.id, label: c.label, title: c.title, description: c.description, count: c.slugs.length }));
}

/** Reads the URL's search, so it renders per request (behind Suspense); the rest of the page is static. */
async function Feed({ searchParams }: { searchParams: PageProps<"/marketplace">["searchParams"] }) {
  const sp = await searchParams;
  const kind = parseKindParam(first(sp.kind));
  const collections = collectionChips();
  const c = first(sp.c);
  const query = {
    q: first(sp.q).slice(0, MAX_QUERY),
    kind,
    collection: collections.some((x) => x.id === c) ? c : null,
  };
  // Saved items live in the visitor's account or browser, so that view loads on the client.
  const initial = kind === "saved" ? null : await marketplaceSearch({ q: query.q, ...filterToQuery(kind), collection: query.collection });
  return <MarketplaceFeed initial={initial} initialQuery={query} collections={collections} catalogTotal={allMarketplaceItems().length} />;
}

function FeedFallback() {
  return (
    <div aria-hidden>
      <div className="mt-8 h-14 rounded-full border border-hairline-2 bg-raised sm:h-16" />
      <div className="mt-8 flex gap-4 overflow-hidden pb-2 pt-1 sm:gap-5">
        {Array.from({ length: 9 }, (_, i) => (
          <div key={i} className="flex w-[76px] shrink-0 flex-col items-center gap-2">
            <span className="mk-skel h-[72px] w-[72px] rounded-full" />
            <span className="flex min-h-[2.5em] items-start text-[12px] leading-tight">
              <span className="mk-skel mt-0.5 h-3 w-14 rounded" />
            </span>
          </div>
        ))}
      </div>
      <div className="mt-4 h-11" />
      <div className="mt-6 min-h-[28px]" />
      <ul className="mt-5 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <li key={i} className="flex">
            <SkeletonCard />
          </li>
        ))}
      </ul>
    </div>
  );
}

const fmtDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { dateStyle: "medium" });

export default function MarketplacePage({ searchParams }: PageProps<"/marketplace">) {
  const total = allMarketplaceItems().length;
  return (
    <main className="relative mx-auto max-w-[1240px] px-5 pb-24 pt-32 sm:px-8 sm:pb-28 sm:pt-32">
      <div
        className="mk-glow pointer-events-none absolute -top-16 left-1/2 h-96 w-[min(1000px,100%)] -translate-x-1/2 opacity-[0.22]"
        aria-hidden
      />
      <header className="relative">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="ds-label !text-accent">{total}</span>
            <span className="h-px w-8 bg-hairline-2" aria-hidden />
            {/* The catalog's count (static); the All chip below also counts community harnesses. */}
            <span className="ds-label">Checked add-ons + community</span>
          </div>
          <Link href="/news" prefetch={false} className="ds-btn ds-btn-glass ds-btn-sm !h-8 !gap-1.5 !px-3 !text-[12.5px]">
            <SparkIcon size={14} /> What&apos;s new
          </Link>
        </div>
        <h1 className="ds-h1 mt-5">
          Marketplace<span className="ds-brand-text">.</span>
        </h1>
        <p className="ds-lead mt-4 max-w-[60ch] !text-[clamp(17px,1.8vw,21px)]">
          Real add-ons that make Claude Code better at your work: skills, tools, helpers and safety settings. Save the ones you like, or add one to a
          harness (your whole Claude Code setup, ready to reuse).
        </p>
        <p className="ds-small mt-3 !text-[13px]">
          Every catalog entry was checked against its source on {fmtDate(CATALOG_VERIFIED_AT)}. Community harnesses are shared by Hangar users.
        </p>
      </header>
      <div className="relative">
        <Suspense fallback={<FeedFallback />}>
          <Feed searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
