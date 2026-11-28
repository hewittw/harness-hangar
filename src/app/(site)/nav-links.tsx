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
    <nav aria-label="Main" className="mr-1 flex items-center gap-0.5 sm:mr-2 sm:gap-1">
      {items.map((n) => {
        const active = path === n.href || path.startsWith(`${n.href}/`);
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={active ? "page" : undefined}
            className={`ds-btn ds-btn-ghost ds-btn-sm whitespace-nowrap !px-2 !text-[13px] md:!px-3.5 md:!text-[13.5px] ${active ? "!bg-sunken !text-ink" : ""}`}
          >
            {n.label}
          </Link>
        );
      })}
    </nav>
  );
}
