import Link from "next/link";
import { formatNewsDate, NEWS_KIND_LABELS, sourceLabel, type CuratedNewsItem } from "@/lib/news/curated";
import { ArrowIcon, ExternalIcon } from "./icons";

/** One "Worth adding" item: what it is, when it came out, where to read more and, if we have it, where to get it. */
export function NewsCard({ item, index }: { item: CuratedNewsItem; index: number }) {
  const titleId = `news-${index}`;
  return (
    <article aria-labelledby={titleId} className="ds-glow ds-lift relative flex h-full flex-col gap-3 p-6">
      <div className="relative flex flex-wrap items-center justify-between gap-2">
        <span className={`ds-chip ${item.kind === "feature" ? "ds-chip-accent" : ""}`}>{NEWS_KIND_LABELS[item.kind]}</span>
        <time dateTime={item.date} className="ds-label">
          {formatNewsDate(item.date)}
        </time>
      </div>
      <h3 id={titleId} className="ds-h3 relative mt-1 break-words !text-[18px]">
        {item.title}
      </h3>
      <p className="ds-small relative">{item.summary}</p>
      <div className="relative mt-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-hairline pt-4">
        <a
          href={item.source_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 py-1 text-[13.5px] font-medium text-ink-2 no-underline transition-colors hover:text-ink"
        >
          Source: {sourceLabel(item.source_url)}
          <ExternalIcon />
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
        {item.entry && (
          <Link
            href={`/marketplace/${item.entry.slug}`}
            className="group inline-flex items-center gap-1.5 py-1 text-[13.5px] font-semibold text-ink no-underline transition-colors hover:text-accent"
          >
            Get it in the Marketplace
            <span className="sr-only">: {item.entry.name}</span>
            <ArrowIcon className="transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0" />
          </Link>
        )}
      </div>
    </article>
  );
}
