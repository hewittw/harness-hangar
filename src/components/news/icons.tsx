const ic = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

export const ArrowIcon = ({ className }: { className?: string }) => (
  <svg {...ic} width={15} height={15} className={className}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

export const ExternalIcon = ({ className }: { className?: string }) => (
  <svg {...ic} width={13} height={13} className={className}>
    <path d="M7 17 17 7M9 7h8v8" />
  </svg>
);

export const ChevronIcon = ({ className }: { className?: string }) => (
  <svg {...ic} width={15} height={15} className={className}>
    <path d="m9 6 6 6-6 6" />
  </svg>
);

export const SparkIcon = ({ className }: { className?: string }) => (
  <svg {...ic} width={16} height={16} className={className}>
    <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6.3 6.3l2.5 2.5M15.2 15.2l2.5 2.5M6.3 17.7l2.5-2.5M15.2 8.8l2.5-2.5" />
  </svg>
);
