"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import type { CatalogKind } from "@/lib/marketplace/catalog";
import type { MarketplaceItem } from "@/lib/marketplace/item";
import { COMMUNITY_PARAM, MARKET_KINDS, MAX_QUERY, kindParam, marketplaceHref, parseKindParam, type KindFilter } from "@/lib/marketplace/kinds";
import { PAGE_SIZE, type SearchPage } from "@/lib/marketplace/search";
import { MarketCard, SkeletonCard } from "./card";
import { StoryArt } from "./cover";
import { ArrowUpIcon, CloseIcon, CommunityIcon, HeartIcon, SearchIcon } from "./glyphs";
import { ItemDetail } from "./detail";
import { Modal } from "./modal";
import { useSaves } from "./saves";
import { useStoredList } from "./use-stored-list";

export type CollectionChip = { id: string; label: string; title: string; description: string; count: number };
type Query = { q: string; kind: KindFilter; collection: string | null };

const SUGGESTIONS = ["github", "database", "testing", "pdf", "design", "security"];
const SEEN_KEY = "hangar:marketplace:seen-stories";

function apiUrl(query: Query, cursor: string | null, saved: ReadonlySet<string>): string {
  const p = new URLSearchParams();
  if (query.q.trim()) p.set("q", query.q.trim().slice(0, MAX_QUERY));
  const k = kindParam(query.kind);
  if (k) p.set("kind", k);
  if (query.collection) p.set("c", query.collection);
  if (cursor) p.set("cursor", cursor);
  if (query.kind === "saved") p.set("slugs", [...saved].join(","));
  return `/api/marketplace?${p}`;
}

/**
 * The Marketplace page's interactive part: search, collection stories, kind chips, the endless feed and the item modal.
 * The server renders the first page; later pages come from GET /api/marketplace as you scroll.
 * Filters live in the URL (?q=&kind=&c=) so a search can be shared. Opening an item pushes /marketplace/<slug>
 * onto the history, so Back closes the modal and a refresh shows the item's own page.
 */
export function MarketplaceFeed({
  initial,
  initialQuery,
  collections,
  catalogTotal,
}: {
  initial: SearchPage | null;
  initialQuery: Query;
  collections: CollectionChip[];
  catalogTotal: number;
}) {
  const { saved, ready } = useSaves();
  const [query, setQuery] = useState<Query>(initialQuery);
  const [input, setInput] = useState(initialQuery.q);
  const [items, setItems] = useState<MarketplaceItem[]>(initial?.items ?? []);
  const [pageStarts, setPageStarts] = useState<number[]>([0]);
  const [nextCursor, setNextCursor] = useState<string | null>(initial?.nextCursor ?? null);
  const [total, setTotal] = useState(initial?.total ?? 0);
  const [kindCounts, setKindCounts] = useState<Record<CatalogKind, number> | null>(initial?.kindCounts ?? null);
  const [communityCount, setCommunityCount] = useState<number | null>(initial?.communityCount ?? null);
  const [loose, setLoose] = useState(initial?.loose ?? false);
  const [status, setStatus] = useState<"idle" | "replacing" | "more" | "error">(initial ? "idle" : "replacing");
  const [seen, setSeen] = useStoredList(SEEN_KEY);
  const searchRef = useRef<HTMLInputElement>(null);
  const gridRef = useRef<HTMLUListElement>(null);
  const req = useRef(0);
  const abort = useRef<AbortController | null>(null);
  const savedRef = useRef(saved);
  useEffect(() => {
    savedRef.current = saved;
  }, [saved]);
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // ---------- data ----------
  const load = useCallback(async (q: Query, cursor: string | null) => {
    const id = ++req.current;
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    setStatus(cursor ? "more" : "replacing");
    try {
      // The Saved view's own counts only cover saved items, so the other chips get theirs from the same search
      // without the Saved filter. Otherwise they'd all drop to the saved numbers (Skills 0, Harnesses 1, …).
      const savedView = q.kind === "saved";
      const [res, countsRes] = await Promise.all([
        fetch(apiUrl(q, cursor, savedRef.current), { signal: ctrl.signal }),
        savedView && !cursor ? fetch(apiUrl({ ...q, kind: null }, null, savedRef.current), { signal: ctrl.signal }) : null,
      ]);
      if (!res.ok) throw new Error(String(res.status));
      const page = (await res.json()) as SearchPage;
      const counts = countsRes?.ok ? ((await countsRes.json()) as SearchPage) : savedView ? null : page;
      if (id !== req.current) return;
      setItems((cur) => {
        if (!cursor) return page.items;
        const have = new Set(cur.map((i) => i.slug));
        return [...cur, ...page.items.filter((i) => !have.has(i.slug))];
      });
      setPageStarts((cur) => (cursor ? [...cur, Number(cursor)] : [0]));
      setNextCursor(page.nextCursor);
      setTotal(page.total);
      if (counts) {
        setKindCounts(counts.kindCounts);
        setCommunityCount(counts.communityCount);
      }
      if (!cursor) setLoose(page.loose ?? false);
      setStatus("idle");
    } catch (e) {
      if ((e as Error).name === "AbortError" || id !== req.current) return;
      setStatus("error");
    }
  }, []);

  /** Apply a new search: update the URL (no new history entry) and fetch page one. */
  const apply = useCallback(
    (next: Query) => {
      setQuery(next);
      window.history.replaceState(window.history.state, "", marketplaceHref(next));
      void load(next, null);
    },
    [load],
  );

  // The URL can also change from outside the feed: a #tag link in the item dialog, the top bar's Marketplace link,
  // Back/Forward. When it no longer matches what the feed shows, start over from the URL. (Our own replaceState
  // writes always match, so typing doesn't trigger this.) Adjusted during render, as React recommends.
  const urlQuery = useMemo<Query | null>(() => {
    if (pathname !== "/marketplace") return null; // the item dialog is open
    const c = searchParams.get("c");
    return {
      q: (searchParams.get("q") ?? "").slice(0, MAX_QUERY),
      kind: parseKindParam(searchParams.get("kind")),
      collection: c && collections.some((x) => x.id === c) ? c : null,
    };
  }, [pathname, searchParams, collections]);
  const urlHref = urlQuery ? marketplaceHref(urlQuery) : null;
  const [syncedHref, setSyncedHref] = useState(() => marketplaceHref(initialQuery));
  const [fromUrl, setFromUrl] = useState<Query | null>(null);
  if (urlQuery && urlHref && urlHref !== syncedHref) {
    setSyncedHref(urlHref);
    if (urlHref !== marketplaceHref(query)) {
      setQuery(urlQuery);
      setInput(urlQuery.q);
      setFromUrl(urlQuery);
    }
  }
  useEffect(() => {
    if (!fromUrl) return;
    const t = setTimeout(() => {
      setFromUrl(null);
      void load(fromUrl, null);
    }, 0);
    return () => clearTimeout(t);
  }, [fromUrl, load]);

  // Saved view: needs the saves first (account or this browser), so it loads on the client.
  const savedKey = query.kind === "saved" ? [...saved].sort().join(",") : "";
  useEffect(() => {
    if (query.kind !== "saved" || !ready) return;
    const t = setTimeout(() => void load(query, null), 0);
    return () => clearTimeout(t);
    // Re-run when the set of saves changes while looking at them.
  }, [query.kind, ready, savedKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Typing: wait for a pause, then search.
  useEffect(() => {
    if (input === query.q) return;
    const t = setTimeout(() => apply({ ...query, q: input }), 220);
    return () => clearTimeout(t);
  }, [input]); // eslint-disable-line react-hooks/exhaustive-deps

  // Endless scroll: load the next page when its placeholders near the screen.
  useEffect(() => {
    // Watch every placeholder, so jumping straight to the bottom (End key, a long flick) also loads.
    const els = gridRef.current?.querySelectorAll<HTMLElement>("li[data-skel]");
    if (!els?.length || !nextCursor || status !== "idle") return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && void load(query, nextCursor), {
      rootMargin: "900px 0px",
    });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [nextCursor, status, query, load, items.length]);

  // ---------- keyboard ----------
  useEffect(() => {
    // Autofocus the search on desktop only (on phones it would pop the keyboard over the page).
    if (window.matchMedia("(min-width: 768px) and (pointer: fine)").matches && !window.location.hash) {
      searchRef.current?.focus({ preventScroll: true });
    }
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable=true], dialog")) return;
      e.preventDefault();
      searchRef.current?.focus();
      searchRef.current?.select();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /** Arrow keys move between cards, row by row. */
  const onGridKey = (e: KeyboardEvent<HTMLUListElement>) => {
    const keys: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 0, ArrowUp: 0, Home: 0, End: 0 };
    if (!(e.key in keys)) return;
    const from = (e.target as HTMLElement).closest<HTMLElement>("[data-grid-index]");
    if (!from || !gridRef.current) return;
    const i = Number(from.dataset.gridIndex);
    const cols = getComputedStyle(gridRef.current).gridTemplateColumns.split(" ").filter(Boolean).length || 1;
    const last = items.length - 1;
    const to =
      e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "ArrowDown" ? i + cols : e.key === "ArrowUp" ? i - cols : e.key === "Home" ? 0 : last;
    if (to < 0 || to > last) return;
    e.preventDefault();
    gridRef.current.querySelector<HTMLElement>(`[data-grid-index="${to}"]`)?.focus();
  };

  // ---------- modal ----------
  const openSlug = pathname.startsWith("/marketplace/") ? decodeURIComponent(pathname.slice("/marketplace/".length)) : null;
  const [extra, setExtra] = useState<MarketplaceItem | null>(null);
  const openItem = useMemo(
    () => (openSlug ? (items.find((i) => i.slug === openSlug) ?? (extra?.slug === openSlug ? extra : null)) : null),
    [openSlug, items, extra],
  );
  const pushed = useRef(false);

  // Forward navigation can reopen an item that isn't loaded any more: fetch just that one.
  useEffect(() => {
    if (!openSlug || openItem) return;
    let live = true;
    fetch(`/api/marketplace?slugs=${encodeURIComponent(openSlug)}`)
      .then((r) => r.json() as Promise<SearchPage>)
      .then((p) => live && p.items[0] && setExtra(p.items[0]))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [openSlug, openItem]);

  const open = useCallback((item: MarketplaceItem) => {
    pushed.current = true;
    window.history.pushState(null, "", `/marketplace/${item.slug}`);
  }, []);
  const close = useCallback(() => {
    if (pushed.current) {
      pushed.current = false;
      window.history.back();
    } else {
      window.history.replaceState(null, "", marketplaceHref(query));
    }
  }, [query]);

  // ---------- render ----------
  const isSaved = query.kind === "saved";
  const replacing = status === "replacing";
  const chips: { key: string; label: string; filter: KindFilter; count: number | null }[] = [
    { key: "all", label: "All", filter: null, count: kindCounts ? Object.values(kindCounts).reduce((a, b) => a + b, 0) : null },
    ...MARKET_KINDS.map((k) => ({ key: k.param, label: k.chip, filter: k.kind as KindFilter, count: kindCounts?.[k.kind] ?? null })),
    // Harnesses Hangar users shared. The tab stays so people learn they can share their own, but a 0 count is
    // hidden: an empty tab opens a "Be the first" message instead.
    { key: COMMUNITY_PARAM, label: "Community", filter: "community", count: communityCount ? communityCount : null },
  ];
  const summary = replacing
    ? "Searching…"
    : status === "error"
      ? "Something went wrong loading results."
      : `${loose ? "No exact match. " : ""}${total} ${loose ? (total === 1 ? "close match" : "close matches") : total === 1 ? "add-on" : "add-ons"}${query.q.trim() ? ` for “${query.q.trim()}”` : ""}${
          query.collection ? ` in ${collections.find((c) => c.id === query.collection)?.title ?? "this collection"}` : ""
        }`;
  const activeCollection = collections.find((c) => c.id === query.collection);

  const pickCollection = (id: string) => {
    const next = query.collection === id ? null : id;
    if (next && !seen.includes(next)) setSeen([...seen, next]);
    apply({ ...query, collection: next, kind: isSaved ? null : query.kind });
  };

  return (
    <>
      {/* Search: the one obvious thing to do on this page. */}
      <form
        role="search"
        className="relative mt-8"
        onSubmit={(e) => {
          e.preventDefault();
          if (input !== query.q) apply({ ...query, q: input });
          searchRef.current?.blur();
        }}
      >
        <label htmlFor="mk-search" className="sr-only">
          Search the Marketplace
        </label>
        <span className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 text-ink-3 sm:left-6">
          <SearchIcon size={22} />
        </span>
        <input
          ref={searchRef}
          id="mk-search"
          type="search"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          spellCheck={false}
          maxLength={MAX_QUERY}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && input) {
              e.preventDefault();
              setInput("");
              apply({ ...query, q: "" });
            }
          }}
          placeholder="Search skills, MCP tools…"
          className="mk-search h-14 w-full rounded-full border border-hairline-2 bg-raised pl-14 pr-14 text-[16px] font-medium text-ink shadow-[var(--shadow-card)] placeholder:text-ink-3 sm:h-16 sm:pl-16 sm:text-[18px] md:pr-28"
        />
        <span className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-2">
          {input ? (
            <button
              type="button"
              className="ds-icon-btn !h-9 !w-9"
              aria-label="Clear search"
              onClick={() => {
                setInput("");
                apply({ ...query, q: "" });
                searchRef.current?.focus();
              }}
            >
              <CloseIcon size={16} />
            </button>
          ) : (
            <span className="mr-2 hidden items-center gap-1.5 text-[12.5px] text-ink-3 md:flex" aria-hidden>
              Press <kbd className="ds-kbd">/</kbd>
            </span>
          )}
        </span>
      </form>

      {/* Keyboard shortcut past the stories and chips. */}
      <a
        href="#mk-results"
        className="ds-btn ds-btn-glass ds-btn-sm sr-only focus-visible:not-sr-only focus-visible:absolute focus-visible:z-20 focus-visible:mt-2"
      >
        Skip to results
      </a>

      {/* Stories: curated collections. */}
      <section aria-labelledby="mk-collections" className="mt-8">
        <h2 id="mk-collections" className="sr-only">
          Collections
        </h2>
        <ul className="mk-stories -mx-5 flex gap-4 overflow-x-auto px-5 pb-2 pt-1 sm:mx-0 sm:gap-5 sm:px-0">
          {collections.map((c) => {
            const active = query.collection === c.id;
            return (
              <li key={c.id} className="shrink-0">
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => pickCollection(c.id)}
                  title={c.description}
                  className="mk-story group flex w-[76px] flex-col items-center gap-2 rounded-ds-md bg-transparent p-0 text-center"
                >
                  <span className="mk-ring relative block h-[72px] w-[72px] rounded-full p-[3px]" data-active={active || undefined} data-seen={(!active && seen.includes(c.id)) || undefined}>
                    <span className="block h-full w-full rounded-full border-[3px] border-canvas transition-transform duration-200 group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100">
                      <StoryArt id={c.id} label={c.label} />
                    </span>
                  </span>
                  <span className={`line-clamp-2 min-h-[2.5em] text-[12px] leading-tight ${active ? "font-semibold text-ink" : "text-ink-2"}`}>{c.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Kind chips */}
      <div className="mk-chips -mx-5 mt-4 flex gap-2 overflow-x-auto px-5 py-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0" role="group" aria-label="Show only">
        {chips.map((c) => {
          const active = query.kind === c.filter;
          return (
            <button
              key={c.key}
              type="button"
              aria-pressed={active}
              onClick={() => apply({ ...query, kind: c.filter })}
              className={`ds-btn ds-btn-sm shrink-0 !h-9 !gap-1.5 !px-3.5 !text-[13.5px] ${active ? "ds-btn-solid" : "ds-btn-glass"}`}
            >
              {c.label}
              {c.count !== null && (
                <span className={`font-[family-name:var(--font-code)] text-[11.5px] font-medium tabular-nums ${active ? "opacity-75" : "text-ink-3"}`}>{c.count}</span>
              )}
            </button>
          );
        })}
        <button
          type="button"
          aria-pressed={isSaved}
          onClick={() => apply({ ...query, kind: isSaved ? null : "saved" })}
          className={`ds-btn ds-btn-sm shrink-0 !h-9 !gap-1.5 !px-3.5 !text-[13.5px] ${isSaved ? "ds-btn-solid" : "ds-btn-glass"}`}
        >
          <HeartIcon size={14} filled={isSaved || saved.size > 0} className={isSaved ? "" : "text-accent"} />
          Saved
          {ready && <span className={`font-[family-name:var(--font-code)] text-[11.5px] font-medium tabular-nums ${isSaved ? "opacity-75" : "text-ink-3"}`}>{saved.size}</span>}
        </button>
      </div>

      {/* Result line */}
      <div className="mt-6 flex min-h-[28px] flex-wrap items-center justify-between gap-3">
        <p id="mk-results" tabIndex={-1} className="ds-label scroll-mt-32 !tracking-[0.14em] outline-none" aria-live="polite" aria-atomic="true">
          {summary}
        </p>
        {activeCollection && (
          <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm !h-7 !px-2.5 !text-[12.5px]" onClick={() => pickCollection(activeCollection.id)}>
            <CloseIcon size={12} /> {activeCollection.label}
          </button>
        )}
      </div>
      {activeCollection && <p className="ds-small mt-1 max-w-[70ch]">{activeCollection.description}</p>}

      {/* Feed */}
      {items.length === 0 && replacing ? (
        <ul className="mt-5 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3" aria-hidden>
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i} className="flex">
              <SkeletonCard />
            </li>
          ))}
        </ul>
      ) : items.length === 0 && status !== "error" ? (
        <EmptyState
          saved={isSaved}
          community={query.kind === "community"}
          q={query.q.trim()}
          onSuggest={(s) => {
            setInput(s);
            apply({ q: s, kind: null, collection: null });
          }}
          onReset={() => {
            setInput("");
            apply({ q: "", kind: null, collection: null });
          }}
        />
      ) : (
        <ul
          ref={gridRef}
          onKeyDown={onGridKey}
          className={`mk-feed mt-5 grid grid-cols-2 gap-3 transition-opacity duration-200 sm:gap-5 lg:grid-cols-3 ${replacing ? "opacity-50" : ""}`}
          aria-busy={replacing || status === "more"}
          aria-label="Add-ons"
        >
          {items.map((item, i) => {
            let pageStart = 0;
            for (const s of pageStarts) if (s <= i) pageStart = s;
            return (
              <li key={item.slug} className="flex">
                <MarketCard item={item} index={i - pageStart} onOpen={open} gridIndex={i} />
              </li>
            );
          })}
          {/*
            The next page's placeholders are always there, one per card that's coming, so starting a load never
            pushes anything down and the real cards replace them one for one: no layout shift, even on a fast flick.
          */}
          {nextCursor &&
            status !== "error" &&
            Array.from({ length: Math.max(0, Math.min(PAGE_SIZE, total - items.length)) }, (_, i) => (
              <li key={`skel-${items.length + i}`} data-skel className="flex" aria-hidden>
                <SkeletonCard />
              </li>
            ))}
        </ul>
      )}

      {/* More / end */}
      {/* Tall enough for the button and for the end state, so swapping one for the other doesn't move the footer. */}
      <div className="mt-10 flex min-h-[200px] flex-col items-center justify-start text-center">
        {status === "error" ? (
          <div role="alert" className="flex flex-col items-center gap-3">
            <p className="ds-small">Couldn&apos;t load more add-ons. Check your connection.</p>
            <button type="button" className="ds-btn ds-btn-glass ds-btn-sm" onClick={() => void load(query, items.length ? nextCursor : null)}>
              Try again
            </button>
          </div>
        ) : nextCursor ? (
          <button type="button" className="ds-btn ds-btn-glass ds-btn-sm" disabled={status !== "idle"} onClick={() => void load(query, nextCursor)}>
            {status === "more" ? "Loading…" : `Show more (${total - items.length} left)`}
          </button>
        ) : items.length > 0 && !replacing ? (
          <EndState total={total} catalogTotal={catalogTotal} filtered={Boolean(query.q.trim() || query.kind || query.collection)} />
        ) : null}
      </div>

      {openItem && (
        <Modal
          key={openItem.slug}
          labelledBy={`mk-detail-${openItem.slug}`}
          onClose={close}
          returnFocus={() => document.querySelector<HTMLElement>(`[data-card-link="${openItem.slug}"]`) ?? searchRef.current}
        >
          <ItemDetail item={openItem} variant="modal" titleId={`mk-detail-${openItem.slug}`} />
        </Modal>
      )}
    </>
  );
}

function EmptyState({
  saved,
  community,
  q,
  onSuggest,
  onReset,
}: {
  saved: boolean;
  community: boolean;
  q: string;
  onSuggest: (s: string) => void;
  onReset: () => void;
}) {
  if (community && !q) {
    return (
      <div className="ds-glow mt-5 flex flex-col items-center gap-4 px-6 py-14 text-center">
        <span className="grid h-14 w-14 place-items-center rounded-full ds-mark" aria-hidden>
          <CommunityIcon size={24} />
        </span>
        <h2 className="ds-h3">Be the first to share a harness</h2>
        <p className="ds-small max-w-[48ch]">
          Nobody has shared one yet. Open one of your harnesses on My harnesses and press &ldquo;Share to Marketplace&rdquo;. Hangar checks it for
          anything private before anyone else can see it.
        </p>
        <Link href="/library" className="ds-btn ds-btn-glass ds-btn-sm">
          Go to My harnesses
        </Link>
      </div>
    );
  }
  if (saved && !q) {
    return (
      <div className="ds-glow mt-5 flex flex-col items-center gap-4 px-6 py-14 text-center">
        <span className="grid h-14 w-14 place-items-center rounded-full ds-mark" aria-hidden>
          <HeartIcon size={26} filled />
        </span>
        <h2 className="ds-h3">No saves yet</h2>
        <p className="ds-small max-w-[44ch]">Double-tap any card, or press its heart, to save it here for later.</p>
        <button type="button" className="ds-btn ds-btn-glass ds-btn-sm" onClick={onReset}>
          Browse everything
        </button>
      </div>
    );
  }
  return (
    <div className="ds-glow mt-5 flex flex-col items-center gap-4 px-6 py-14 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-full border border-hairline bg-sunken text-ink-2" aria-hidden>
        <SearchIcon size={24} />
      </span>
      <h2 className="ds-h3">{q ? <>Nothing matches &ldquo;{q}&rdquo;</> : "Nothing here with these filters"}</h2>
      <p className="ds-small max-w-[48ch]">Try a shorter word, or one of these:</p>
      <div className="flex flex-wrap justify-center gap-2">
        {SUGGESTIONS.map((s) => (
          <button key={s} type="button" className="ds-btn ds-btn-glass ds-btn-sm" onClick={() => onSuggest(s)}>
            {s}
          </button>
        ))}
      </div>
      <button type="button" className="ds-btn ds-btn-ghost ds-btn-sm" onClick={onReset}>
        Clear search and filters
      </button>
    </div>
  );
}

function EndState({ total, catalogTotal, filtered }: { total: number; catalogTotal: number; filtered: boolean }) {
  return (
    <div className="flex flex-col items-center gap-3">
      <span className="mk-end-line h-px w-40" aria-hidden />
      <p className="ds-h3 !text-[18px]">You&apos;ve seen everything</p>
      <p className="ds-small">
        {filtered ? `That's all ${total} for this search, out of ${Math.max(total, catalogTotal)} add-ons.` : `All ${total} add-ons.`}
      </p>
      <button
        type="button"
        className="ds-btn ds-btn-ghost ds-btn-sm"
        onClick={() => {
          const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          window.scrollTo({ top: 0, behavior: smooth ? "smooth" : "auto" });
          document.getElementById("mk-search")?.focus({ preventScroll: true });
        }}
      >
        <ArrowUpIcon /> Back to top
      </button>
    </div>
  );
}
