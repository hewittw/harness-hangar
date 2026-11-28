"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/**
 * The one top-bar nav, in display order. Items marked `signedIn` only show when signed in, so signing in adds
 * items without moving the ones everyone sees. To add a page, add one line here (for example a Marketplace item
 * for everyone, or a "Write a skill" item with `signedIn: true`).
 */
const NAV: { href: string; label: string; signedIn?: true; /** Path prefix that marks the item active (default: href). */ match?: string }[] = [
  { href: "/library", label: "My harnesses", signedIn: true },
  { href: "/skills/new", label: "Write a skill", signedIn: true, match: "/skills" },
  { href: "/make", label: "Combine", signedIn: true },
  { href: "/marketplace", label: "Marketplace" },
  { href: "/demo", label: "Demo" },
];

export function NavLinks({ signedIn }: { signedIn: boolean }) {
  const items = NAV.filter((n) => signedIn || !n.signedIn);
  const path = usePathname();
  // Five signed-in items fit a 390 px phone row with 8 px clear of each screen edge (tighter type and padding below
  // sm). On anything narrower the row scrolls sideways inside itself (never cut off on the left), with a fade on the
  // edge that has more. The account menu sits in the top row, so it is always reachable whatever this row does.
  const ref = useRef<HTMLElement>(null);
  const [fade, setFade] = useState<"" | "left" | "right" | "both">("");
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const more = el.scrollWidth - el.clientWidth;
      const left = el.scrollLeft > 2;
      const right = more - el.scrollLeft > 2;
      setFade(left && right ? "both" : left ? "left" : right ? "right" : "");
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    el.addEventListener("scroll", update, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", update);
    };
  }, []);
  const mask = {
    "": undefined,
    left: "linear-gradient(to right, transparent, #000 40px)",
    right: "linear-gradient(to left, transparent, #000 40px)",
    both: "linear-gradient(to right, transparent, #000 40px, #000 calc(100% - 40px), transparent)",
  }[fade];
  return (
    <nav
      ref={ref}
      aria-label="Main"
      className="flex max-w-full items-center gap-0 overflow-x-auto px-2 [scrollbar-width:none] [scroll-padding-inline:8px] sm:mr-2 sm:gap-1 sm:px-0"
      style={mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined}
    >
      {items.map((n) => {
        const base = n.match ?? n.href;
        const active = path === n.href || path === base || path.startsWith(`${base}/`);
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={active ? "page" : undefined}
            // When the phone row scrolls, keep the focused item fully in view.
            onFocus={(e) => e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" })}
            className={`ds-btn ds-btn-ghost ds-btn-sm shrink-0 whitespace-nowrap !px-1.5 !text-[12px] sm:!px-2 sm:!text-[13px] md:!px-2.5 md:!text-[13.5px] lg:!px-3.5 focus-visible:!outline-offset-[-2px] ${active ? "!bg-sunken !text-ink" : ""}`}
          >
            {n.label}
          </Link>
        );
      })}
    </nav>
  );
}
