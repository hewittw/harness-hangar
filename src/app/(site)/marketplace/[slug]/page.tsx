import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getCollections } from "@/lib/marketplace/catalog";
import { allMarketplaceItems, getMarketplaceItem } from "@/lib/marketplace/providers";
import type { MarketplaceItem } from "@/lib/marketplace/item";
import { ItemDetail } from "@/components/marketplace/detail";
import { MarketCard } from "@/components/marketplace/card";

/** Every item gets a prerendered page, so shared links open instantly. */
export function generateStaticParams() {
  return allMarketplaceItems().map((i) => ({ slug: i.slug }));
}

export async function generateMetadata({ params }: PageProps<"/marketplace/[slug]">): Promise<Metadata> {
  const item = getMarketplaceItem((await params).slug);
  if (!item) return { title: "Not found · Marketplace · Hangar" };
  return { title: `${item.name} · Marketplace · Hangar`, description: item.tagline };
}

/** Up to three items that share a collection or the most tags with this one. */
function related(item: MarketplaceItem): MarketplaceItem[] {
  const inSame = new Set(getCollections().filter((c) => c.slugs.includes(item.slug)).flatMap((c) => c.slugs));
  const tags = new Set(item.tags);
  return allMarketplaceItems()
    .filter((i) => i.slug !== item.slug)
    .map((i) => ({ i, s: (inSame.has(i.slug) ? 2 : 0) + i.tags.filter((t) => tags.has(t)).length + (i.kind === item.kind ? 1 : 0) }))
    .filter((r) => r.s > 1)
    .sort((a, b) => b.s - a.s || Number(b.i.official) - Number(a.i.official) || a.i.name.localeCompare(b.i.name, "en"))
    .slice(0, 3)
    .map((r) => r.i);
}

/**
 * Reading params happens inside Suspense (Cache Components). Every known slug is prerendered by
 * generateStaticParams, and the proxy (src/proxy.ts) sends an unknown slug to a real 404 before this page renders,
 * so junk slugs never get a cache entry here. The notFound() below is only a safety net.
 */
export default function MarketplaceItemPage({ params }: PageProps<"/marketplace/[slug]">) {
  return (
    <main className="mx-auto max-w-[1240px] px-5 pb-24 pt-28 sm:px-8 sm:pb-28 sm:pt-32">
      <Suspense fallback={<div className="mx-auto mt-14 aspect-[16/7] max-w-[880px] rounded-ds-xl bg-sunken" aria-hidden />}>
        <ItemContent params={params} />
      </Suspense>
    </main>
  );
}

async function ItemContent({ params }: { params: PageProps<"/marketplace/[slug]">["params"] }) {
  const item = getMarketplaceItem((await params).slug);
  if (!item) notFound();
  const more = related(item);
  return (
    <>
      <Link href="/marketplace" className="ds-btn ds-btn-ghost ds-btn-sm -ml-3 !gap-1.5">
        <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M19 12H5M11 18l-6-6 6-6" />
        </svg>
        Marketplace
      </Link>
      <article className="mx-auto mt-4 max-w-[880px]">
        <ItemDetail item={item} variant="page" titleId="mk-item-title" />
      </article>
      {more.length > 0 && (
        <section aria-labelledby="mk-more" className="mx-auto mt-16 max-w-[880px] border-t border-hairline pt-10">
          <h2 id="mk-more" className="ds-h3">
            More like this
          </h2>
          <ul className="mt-5 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
            {more.map((i, n) => (
              <li key={i.slug} className="flex">
                <MarketCard item={i} index={n} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
