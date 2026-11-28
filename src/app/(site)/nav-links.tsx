"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * The one top-bar nav, in display order. Items marked `signedIn` only show when signed in, so signing in adds
 * items without moving the ones everyone sees. To add a page, add one line here (for example a Marketplace item
 * for everyone, or a "Write a skill" item with `signedIn: true`).
 */
const NAV: { href: string; label: string; signedIn?: true }[] = [
  { href: "/library", label: "My harnesses", signedIn: true },
  { href: "/skills/new", label: "Write a skill", signedIn: true },
  { href: "/make", label: "Combine", signedIn: true },
  { href: "/marketplace", label: "Marketplace" },
  { href: "/demo", label: "Demo" },
];

export function NavLinks({ signedIn }: { signedIn: boolean }) {
  const items = NAV.filter((n) => signedIn || !n.signedIn);
  const path = usePathname();
  return (
    // Five signed-in items must fit a 390 px phone row: tighter padding below sm, and if a screen is narrower still,
    // the row scrolls sideways inside itself instead of being cut off on the left.
    <nav aria-label="Main" className="flex max-w-full items-center gap-0 overflow-x-auto [scrollbar-width:none] sm:mr-2 sm:gap-1">
      {items.map((n) => {
        const active = path === n.href || path.startsWith(`${n.href}/`);
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={active ? "page" : undefined}
            className={`ds-btn ds-btn-ghost ds-btn-sm shrink-0 whitespace-nowrap !px-1.5 !text-[12.5px] sm:!px-2 sm:!text-[13px] md:!px-2.5 md:!text-[13.5px] lg:!px-3.5 focus-visible:!outline-offset-[-2px] ${active ? "!bg-sunken !text-ink" : ""}`}
          >
            {n.label}
          </Link>
        );
      })}
    </nav>
  );
}
