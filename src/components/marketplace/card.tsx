"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { memo, useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { itemHref, type MarketplaceItem } from "@/lib/marketplace/item";
import { kindLabel } from "@/lib/marketplace/kinds";
import { KIND_ORDER, partsSummary } from "@/lib/labels";
import { KindIcon } from "@/app/(site)/library/ui";
import { Avatar } from "./avatar";
import { Cover } from "./cover";
import { CheckBadgeIcon, CommunityIcon, HeartIcon } from "./glyphs";
import { useSaves } from "./saves";

/** On touch screens, two taps closer together than this are a double-tap (like), not an open. */
const DOUBLE_MS = 260;

/** The heart button. Pops when saved. */
export function HeartButton({ item, withLabel = false, className = "" }: { item: MarketplaceItem; withLabel?: boolean; className?: string }) {
  const { saved, toggle } = useSaves();
  const on = saved.has(item.slug);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={withLabel ? undefined : on ? `Remove ${item.name} from your saves` : `Save ${item.name}`}
      onClick={() => toggle(item.slug)}
      className={`${withLabel ? "ds-btn ds-btn-glass ds-btn-sm" : "ds-icon-btn !h-10 !w-10"} mk-heart-btn ${on ? "mk-heart-on" : ""} ${className}`}
    >
      <HeartIcon filled={on} size={withLabel ? 16 : 19} className={on ? "mk-pop" : ""} key={String(on)} />
      {withLabel && (on ? "Saved" : "Save")}
    </button>
  );
}

/** The big heart and sparks after a double-click or double-tap. */
function Burst({ at }: { at: { x: number; y: number; id: number } }) {
  return (
    <span className="mk-burst-wrap pointer-events-none absolute z-[3]" style={{ left: at.x, top: at.y }} aria-hidden>
      <span className="mk-burst block">
        <svg width="92" height="92" viewBox="0 0 24 24" className="drop-shadow-[0_8px_24px_rgb(0_0_0/0.35)]">
          <defs>
            <linearGradient id={`mk-heart-${at.id}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="var(--g1)" />
              <stop offset="0.45" stopColor="var(--g3)" />
              <stop offset="1" stopColor="var(--g4)" />
            </linearGradient>
          </defs>
          <path
            fill={`url(#mk-heart-${at.id})`}
            stroke="white"
            strokeWidth="1.2"
            d="M12 20.5s-7.5-4.6-9.3-9.4C1.4 7.6 3.7 4 7.3 4c2 0 3.6 1.1 4.7 2.7C13.1 5.1 14.7 4 16.7 4c3.6 0 5.9 3.6 4.6 7.1-1.8 4.8-9.3 9.4-9.3 9.4Z"
          />
        </svg>
      </span>
      {Array.from({ length: 8 }, (_, i) => (
        <i key={i} className="mk-spark" style={{ ["--a" as string]: `${i * 45}deg`, background: `var(--g${(i % 5) + 1})` }} />
      ))}
    </span>
  );
}

type CardProps = {
  item: MarketplaceItem;
  /** Position in its page, for the staggered fade-in. */
  index?: number;
  /** Opens the item in the modal. Without it, the card is a plain link to the item's page. */
  onOpen?: (item: MarketplaceItem) => void;
  /** Data attribute for arrow-key navigation in the grid. */
  gridIndex?: number;
};

export const MarketCard = memo(function MarketCard({ item, index = 0, onOpen, gridIndex }: CardProps) {
  const { saved, toggle } = useSaves();
  const [burst, setBurst] = useState<{ x: number; y: number; id: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastClick = useRef(0);
  /** How the last press started ("mouse", "pen" or "touch"). Only touch waits to see if a second tap comes. */
  const pointer = useRef<string>("mouse");
  const cardRef = useRef<HTMLElement>(null);
  const titleId = `mk-${item.slug}`;
  const router = useRouter();
  const href = itemHref(item);
  // Community harnesses always open their own page (/marketplace/h/<slug>), which lists every part.
  const go = () => (onOpen && item.source !== "community" ? onOpen(item) : router.push(href));

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  useEffect(() => {
    if (!burst) return;
    const t = setTimeout(() => setBurst(null), 950);
    return () => clearTimeout(t);
  }, [burst]);

  const like = useCallback(
    (e: MouseEvent) => {
      const rect = cardRef.current?.getBoundingClientRect();
      const x = rect ? e.clientX - rect.left : 0;
      const y = rect ? e.clientY - rect.top : 0;
      setBurst({ x: x || (rect?.width ?? 0) / 2, y: y || (rect?.height ?? 0) / 3, id: Date.now() });
      // Like Instagram: a double-tap only ever likes.
      if (!saved.has(item.slug)) toggle(item.slug, true);
    },
    [item.slug, saved, toggle],
  );

  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    // New tab, new window, middle click: let the browser open the item's page.
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    // Keyboard (Enter) and mouse clicks open straight away. With a mouse, the heart button saves.
    if (e.detail === 0 || pointer.current !== "touch") {
      go();
      return;
    }
    // Touch: wait a moment, because a second tap means "like" (Instagram's double-tap).
    const now = performance.now();
    if (now - lastClick.current < DOUBLE_MS) {
      lastClick.current = 0;
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      like(e);
      return;
    }
    lastClick.current = now;
    timer.current = setTimeout(() => {
      timer.current = null;
      go();
    }, DOUBLE_MS);
  };

  return (
    <article
      ref={cardRef}
      aria-labelledby={titleId}
      className="mk-card mk-rise ds-glow ds-lift group relative flex w-full flex-col overflow-hidden !rounded-ds-lg has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-4 has-[a:focus-visible]:outline-(--ds-focus)"
      style={{ ["--i" as string]: Math.min(index, 14) }}
    >
      <Cover slug={item.slug} name={item.name} kind={item.kind} className="aspect-square sm:aspect-[5/4]" />
      {item.official && (
        <span className="mk-glass absolute right-3 top-3 z-[2] inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-semibold text-white">
          <CheckBadgeIcon size={13} /> Official
        </span>
      )}
      {item.community && (
        <span className="mk-glass absolute right-3 top-3 z-[2] inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-semibold text-white">
          <CommunityIcon size={13} /> Community
        </span>
      )}
      {burst && <Burst key={burst.id} at={burst} />}
      <div className="flex flex-1 flex-col gap-1.5 p-3 sm:gap-2 sm:p-4">
        <div className="flex min-w-0 items-center gap-2">
          <Avatar author={item.author} handle={item.authorHandle} size={20} />
          <span className="truncate text-[12.5px] font-medium text-ink-2">
            {item.community && <span className="sr-only">Shared by </span>}
            {item.author}
          </span>
        </div>
        <h3 id={titleId} className="ds-h3 line-clamp-2 min-h-[2.5em] !text-[15px] sm:!text-[17px]">
          <Link
            href={href}
            onClick={onClick}
            onPointerDown={(e) => {
              pointer.current = e.pointerType;
            }}
            prefetch={false}
            data-card-link={item.slug}
            data-grid-index={gridIndex}
            className="text-ink no-underline outline-none after:absolute after:inset-0 after:z-[1] after:content-['']"
          >
            {item.name}
          </Link>
        </h3>
        <p className="ds-small line-clamp-2 min-h-[3em] !text-[13px] sm:!text-[14px]">{item.tagline}</p>
        <div className="mt-auto flex items-center justify-between gap-2 pt-1">
          {item.community ? (
            // Words on wider cards; on a phone-width card, an icon and a number per kind so every count fits.
            <span className="min-w-0 text-[12px] font-semibold tabular-nums text-ink-2" title={partsSummary(item.community.counts)}>
              <span className="sr-only">{partsSummary(item.community.counts)}</span>
              <span className="hidden truncate lg:block" aria-hidden>
                {partsSummary(item.community.counts)}
              </span>
              <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 lg:hidden" aria-hidden>
              {KIND_ORDER.filter((k) => item.community!.counts[k] > 0).map((k) => (
                <span key={k} className="inline-flex items-center gap-0.5">
                  <KindIcon kind={k} className="h-3.5 w-3.5 shrink-0" />
                  {item.community!.counts[k]}
                </span>
              ))}
              </span>
            </span>
          ) : (
            <span className="ds-chip !h-6 !px-2 !text-[11.5px]">{kindLabel(item.kind)}</span>
          )}
          <span className="relative z-[2]">
            <HeartButton item={item} />
          </span>
        </div>
      </div>
    </article>
  );
});

/** Same structure and size as a card (same type sizes and minimum heights), shown while a page loads. */
export function SkeletonCard() {
  return (
    <div className="ds-card flex w-full flex-col overflow-hidden !rounded-ds-lg" aria-hidden>
      <div className="mk-skel aspect-square sm:aspect-[5/4]" />
      <div className="flex flex-1 flex-col gap-1.5 p-3 sm:gap-2 sm:p-4">
        <div className="flex items-center gap-2">
          <span className="mk-skel h-5 w-5 shrink-0 rounded-full" />
          <span className="mk-skel h-3 w-24 rounded" />
        </div>
        <div className="ds-h3 flex min-h-[2.5em] items-center !text-[15px] sm:!text-[17px]">
          <span className="mk-skel h-[0.9em] w-4/5 rounded" />
        </div>
        <div className="ds-small flex min-h-[3em] flex-col justify-center gap-[0.5em] !text-[13px] sm:!text-[14px]">
          <span className="mk-skel h-[0.8em] w-full rounded" />
          <span className="mk-skel h-[0.8em] w-2/3 rounded" />
        </div>
        <div className="mt-auto flex items-center justify-between gap-2 pt-1">
          <span className="mk-skel h-6 w-16 rounded-full" />
          <span className="mk-skel h-10 w-10 rounded-full" />
        </div>
      </div>
    </div>
  );
}

