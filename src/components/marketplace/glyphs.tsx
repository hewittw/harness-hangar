import type { ReactNode } from "react";
import type { CatalogKind } from "@/lib/marketplace/catalog";

/** Icons for the Marketplace. Line icons in the site's style (1.7 stroke, round caps). */

const base = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

const KIND_PATHS: Record<CatalogKind, ReactNode> = {
  skill: <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />,
  mcp_server: <path d="M9 2v5M15 2v5M6 7h12v4a6 6 0 0 1-12 0V7ZM12 17v5" />,
  agent: (
    <>
      <rect x="4" y="7" width="16" height="12" rx="3" />
      <path d="M12 3v4M9 13h.01M15 13h.01" />
    </>
  ),
  plugin: (
    <>
      <path d="M9 3h6v4a2 2 0 1 0 4 0h2v6h-3a2 2 0 1 0 0 4h3v4H3V3h6Z" />
    </>
  ),
  hook: <path d="M7 4v9a5 5 0 0 0 10 0v-2M14 14l3-3 3 3" />,
  harness: (
    <>
      <path d="m12 3 9 5-9 5-9-5 9-5Z" />
      <path d="m3 13 9 5 9-5" />
    </>
  ),
};

export function KindGlyph({ kind, size = 18, className }: { kind: CatalogKind; size?: number; className?: string }) {
  return (
    <svg {...base} width={size} height={size} className={className}>
      {KIND_PATHS[kind]}
    </svg>
  );
}

export function HeartIcon({ filled, size = 20, className }: { filled?: boolean; size?: number; className?: string }) {
  return (
    <svg {...base} width={size} height={size} className={className} fill={filled ? "currentColor" : "none"} strokeWidth={1.9}>
      <path d="M12 20.5s-7.5-4.6-9.3-9.4C1.4 7.6 3.7 4 7.3 4c2 0 3.6 1.1 4.7 2.7C13.1 5.1 14.7 4 16.7 4c3.6 0 5.9 3.6 4.6 7.1-1.8 4.8-9.3 9.4-9.3 9.4Z" />
    </svg>
  );
}

export const SearchIcon = ({ size = 20 }: { size?: number }) => (
  <svg {...base} width={size} height={size}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

export const CloseIcon = ({ size = 18 }: { size?: number }) => (
  <svg {...base} width={size} height={size}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);

export const ExternalIcon = ({ size = 14 }: { size?: number }) => (
  <svg {...base} width={size} height={size}>
    <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
  </svg>
);

export const CheckBadgeIcon = ({ size = 14 }: { size?: number }) => (
  <svg {...base} width={size} height={size}>
    <path d="m12 2 2.4 1.8 3-.2.9 2.9 2.5 1.7-.9 2.8.9 2.8-2.5 1.7-.9 2.9-3-.2L12 22l-2.4-1.8-3 .2-.9-2.9-2.5-1.7.9-2.8-.9-2.8 2.5-1.7.9-2.9 3 .2L12 2Z" />
    <path d="m8.5 12 2.5 2.5 4.5-5" />
  </svg>
);

export const ArrowUpIcon = ({ size = 16 }: { size?: number }) => (
  <svg {...base} width={size} height={size}>
    <path d="M12 19V5M6 11l6-6 6 6" />
  </svg>
);

export const PlusIcon = ({ size = 16 }: { size?: number }) => (
  <svg {...base} width={size} height={size}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const SparkIcon = ({ size = 16 }: { size?: number }) => (
  <svg {...base} width={size} height={size}>
    <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6.3 6.3l2.5 2.5M15.2 15.2l2.5 2.5M6.3 17.7l2.5-2.5M15.2 8.8l2.5-2.5" />
  </svg>
);

/** Two people: the Community badge (harnesses Hangar users shared). */
export function CommunityIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} {...base} strokeWidth={2}>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 19c.8-3.2 3.2-5 6-5s5.2 1.8 6 5" />
      <path d="M16 5.2a3 3 0 0 1 0 5.6M18 14.3c1.5.7 2.6 2.4 3 4.7" />
    </svg>
  );
}
