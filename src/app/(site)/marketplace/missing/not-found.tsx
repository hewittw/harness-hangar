import Link from "next/link";
import { ArrowIcon, Kicker } from "../../library/ui";

/** A Marketplace link to an item that isn't in the catalog: mistyped, or the item was removed. */
export default function MarketplaceItemNotFound() {
  return (
    <main className="mx-auto max-w-[1240px] px-5 pb-24 pt-32 sm:px-8 sm:pb-28 sm:pt-32">
      <section className="ds-glow ds-noise relative mx-auto max-w-[720px] overflow-hidden !rounded-ds-xl px-6 py-14 text-center sm:px-12 sm:py-16">
        <div className="pointer-events-none absolute -bottom-40 left-1/2 h-72 w-[560px] -translate-x-1/2 rounded-full opacity-30 blur-[90px]" style={{ background: "var(--brand)" }} aria-hidden />
        <div className="relative flex flex-col items-center">
          <Kicker n="404">Not found</Kicker>
          <h1 className="ds-h1 mt-6">This item isn&apos;t in the Marketplace</h1>
          <p className="ds-lead mx-auto mt-4 max-w-[40ch] !text-[18px]">The link may have a typo, or the item was taken out of the Marketplace.</p>
          <Link href="/marketplace" className="ds-btn ds-btn-solid ds-btn-lg mt-8">
            Browse the Marketplace <ArrowIcon />
          </Link>
        </div>
      </section>
    </main>
  );
}
