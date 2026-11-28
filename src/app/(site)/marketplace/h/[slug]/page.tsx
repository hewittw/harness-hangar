import Link from "next/link";
import { Suspense, cache } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getCommunityHarness } from "@/lib/server/community";
import { communityItem, reviewForShare } from "@/lib/marketplace/community";
import { marketplaceHref } from "@/lib/marketplace/kinds";
import { KIND_ORDER, kindCount } from "@/lib/labels";
import { siteUrl } from "@/lib/site";
import { Cover } from "@/components/marketplace/cover";
import { CommunityIcon } from "@/components/marketplace/glyphs";
import { HeartButton } from "@/components/marketplace/card";
import { CopyHarnessButton } from "@/components/marketplace/copy-harness";
import { CautionList, SharedParts } from "@/components/marketplace/shared-parts";
import { CopyButton } from "@/components/copy-button";

/**
 * A harness a Hangar user shared: /marketplace/h/<slug>. Read-only, public, and read fresh on every visit
 * (through the anon role and the public-read RLS policies), so an unshared harness is gone at once.
 */

const shared = cache(async (slug: string) => {
  try {
    return await getCommunityHarness(slug);
  } catch (e) {
    console.error("shared harness page", e);
    return null;
  }
});

export async function generateMetadata({ params }: PageProps<"/marketplace/h/[slug]">): Promise<Metadata> {
  const h = await shared((await params).slug);
  if (!h) return { title: "Not found · Marketplace · Hangar" };
  return {
    title: `${h.name} · Community harness · Hangar`,
    description: h.description || `A Claude Code setup shared by ${h.publisherName} in the Hangar Marketplace.`,
  };
}

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { dateStyle: "medium" });

export default function SharedHarnessPage({ params }: PageProps<"/marketplace/h/[slug]">) {
  return (
    <main className="mx-auto max-w-[1240px] px-5 pb-24 pt-28 sm:px-8 sm:pb-28 sm:pt-32">
      <Link href={marketplaceHref({ kind: "community" })} className="ds-btn ds-btn-ghost ds-btn-sm -ml-3 !gap-1.5">
        <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M19 12H5M11 18l-6-6 6-6" />
        </svg>
        Community harnesses
      </Link>
      <Suspense fallback={<div className="mx-auto mt-4 aspect-[16/7] max-w-[880px] rounded-ds-xl bg-sunken" aria-hidden />}>
        <SharedContent params={params} />
      </Suspense>
    </main>
  );
}

async function SharedContent({ params }: { params: PageProps<"/marketplace/h/[slug]">["params"] }) {
  const h = await shared((await params).slug);
  if (!h) notFound();
  const item = communityItem(h);
  const review = reviewForShare(h);
  const link = `${siteUrl()}/marketplace/h/${h.slug}`;
  const kinds = KIND_ORDER.filter((k) => h.counts[k] > 0);

  return (
    <article className="mx-auto mt-4 max-w-[880px]">
      <Cover slug={h.slug} name={h.name} kind="harness" size="hero" className="aspect-[16/7] rounded-ds-xl" />
      <div className="mt-8 flex flex-wrap items-center gap-2">
        <span className="ds-chip ds-chip-accent">
          <CommunityIcon size={13} /> Community
        </span>
        <span className="ds-chip">Harness</span>
      </div>
      <h1 className="ds-h1 mt-4 break-words">{h.name}</h1>
      {h.description && <p className="ds-lead mt-3 max-w-[60ch] !text-[18px] [overflow-wrap:anywhere] sm:!text-[20px]">{h.description}</p>}
      <p className="mt-4 text-[14.5px] text-ink-2">
        Shared by <span className="font-semibold text-ink">{h.publisherName}</span> on {fmtDate(h.publishedAt)}
      </p>
      <p className="ds-small mt-4 max-w-[64ch]">
        A harness is a whole Claude Code setup: the rules, skills, tools and safety settings that make Claude work your way. This one was made by
        another Hangar user. Everything in it is listed below, exactly as you&apos;d get it.
      </p>
      <nav aria-label="What's inside" className="mt-4 flex flex-wrap gap-1.5">
        {kinds.map((k) => (
          <a key={k} href={`#shared-${k}`} className="ds-chip no-underline transition-colors hover:border-hairline-2 hover:text-ink">
            {kindCount(k, h.counts[k])}
          </a>
        ))}
      </nav>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <CopyHarnessButton slug={h.slug} />
        <HeartButton item={item} withLabel />
      </div>

      <section aria-labelledby="share-link" className="mt-8">
        <h2 id="share-link" className="ds-label">
          Share link
        </h2>
        <div className="mt-2 flex flex-col items-start gap-2 sm:flex-row sm:items-center">
          <code className="ds-code w-full min-w-0 flex-1 !px-3 !py-2 !text-[12.5px] ![word-break:normal] [overflow-wrap:anywhere]">{link}</code>
          <CopyButton text={link} label="Copy link" />
        </div>
      </section>

      <div className="mt-8 rounded-ds-lg border border-hairline bg-sunken p-5 text-[14.5px] leading-relaxed text-ink-2">
        <p>
          <span className="font-semibold text-ink">Shared by someone else.</span> Hangar checked it for keys, emails and other private details, but not
          whether it does what it says. Read it before you install it, especially any hooks and allow rules.
        </p>
      </div>

      {(review.hooks.length > 0 || review.allows.length > 0) && (
        <div className="mt-6">
          <CautionList hooks={review.hooks} allows={review.allows} who="them" />
        </div>
      )}

      <div className="mt-12">
        <SharedParts parts={h.parts} />
      </div>
    </article>
  );
}
