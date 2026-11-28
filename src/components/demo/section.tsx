import type { ReactNode } from "react";

/** A numbered section in the landing page's style: "01 —— kicker", a big title, an optional lede. */
export function DemoSection({
  id,
  n,
  kicker,
  title,
  lede,
  children,
}: {
  id: string;
  n: string;
  kicker: string;
  title: ReactNode;
  lede?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-28 py-16 sm:py-24">
      <div className="flex items-center gap-3">
        <span className="ds-label !text-accent">{n}</span>
        <span className="h-px w-8 bg-hairline-2" />
        <span className="ds-label">{kicker}</span>
      </div>
      <h2 id={`${id}-title`} className="ds-h1 mt-5 max-w-[22ch]">
        {title}
      </h2>
      {lede && <p className="ds-lead mt-5 max-w-[62ch] !text-[clamp(17px,1.8vw,21px)]">{lede}</p>}
      <div className="mt-10 sm:mt-12">{children}</div>
    </section>
  );
}

/** A collapsible row (FAQ and the full walkthrough): native <details>, so it works with the keyboard and without JS. */
export function Disclosure({ summary, sub, children, big }: { summary: ReactNode; sub?: ReactNode; children: ReactNode; big?: boolean }) {
  return (
    <details className="ds-glow group">
      <summary
        className={`flex cursor-pointer list-none items-center justify-between gap-4 rounded-[inherit] [&::-webkit-details-marker]:hidden ${big ? "p-6 sm:p-8" : "px-5 py-4 sm:px-7 sm:py-5"}`}
      >
        <span className="min-w-0">
          <span className={big ? "ds-h2 block !text-[clamp(22px,3vw,30px)]" : "ds-h3 block !text-[18px]"}>{summary}</span>
          {sub && <span className="ds-small mt-1 block">{sub}</span>}
        </span>
        <span
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-hairline bg-sunken text-ink-2 transition-transform duration-200 group-open:rotate-180"
          aria-hidden
        >
          <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      </summary>
      <div className={big ? "border-t border-hairline px-4 pb-6 pt-6 sm:px-8 sm:pb-8" : "px-5 pb-5 sm:px-7 sm:pb-6"}>{children}</div>
    </details>
  );
}
