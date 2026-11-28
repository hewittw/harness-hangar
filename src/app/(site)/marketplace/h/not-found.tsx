import Link from "next/link";
import { ArrowIcon, Kicker } from "../../library/ui";

/** A shared-harness link that doesn't work: never shared, unshared since, or mistyped. */
export default function SharedHarnessNotFound() {
  return (
    <main className="mx-auto max-w-[1240px] px-5 pb-24 pt-32 sm:px-8 sm:pb-28 sm:pt-32">
      <section className="ds-glow ds-noise relative mx-auto max-w-[720px] overflow-hidden !rounded-ds-xl px-6 py-14 text-center sm:px-12 sm:py-16">
        <div className="pointer-events-none absolute -bottom-40 left-1/2 h-72 w-[560px] -translate-x-1/2 rounded-full opacity-30 blur-[90px]" style={{ background: "var(--brand)" }} aria-hidden />
        <div className="relative flex flex-col items-center">
          <Kicker n="404">Not shared</Kicker>
          <h1 className="ds-h1 mt-6">This harness isn&apos;t shared</h1>
          <p className="ds-lead mx-auto mt-4 max-w-[40ch] !text-[18px]">The person who shared it may have unpublished it, or the link has a typo.</p>
          <Link href="/marketplace?kind=community" className="ds-btn ds-btn-solid ds-btn-lg mt-8">
            See community harnesses <ArrowIcon />
          </Link>
        </div>
      </section>
    </main>
  );
}
