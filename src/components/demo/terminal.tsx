import type { ReactNode } from "react";

export const BAD = "#ff7a7a";
export const GOOD = "#3dd68c";

/**
 * A terminal mockup in the landing page's style (same ds-terminal look as the home page's "Your terminal" section).
 * `tone` tints the window bar: "bad" for the before picture, "good" for the after.
 */
export function Terminal({ title, label, tone, children }: { title: string; label?: string; tone?: "bad" | "good"; children: ReactNode }) {
  // Fixed colors: the terminal is dark in both themes, so theme tokens could lose contrast here.
  const tint = tone === "bad" ? BAD : tone === "good" ? GOOD : undefined;
  return (
    <figure className="ds-terminal relative m-0 flex h-full flex-col">
      <div className="ds-terminal-bar">
        <i style={{ background: "#ff5f57" }} />
        <i style={{ background: "#febc2e" }} />
        <i style={{ background: "#28c840" }} />
        <span className="ml-3 min-w-0 flex-1 truncate font-[family-name:var(--font-code)] text-[12px] text-white/40">{title}</span>
        {label && (
          <span
            className="shrink-0 rounded-full border px-2.5 py-0.5 font-[family-name:var(--font-code)] text-[11px]"
            style={tint ? { color: tint, borderColor: `color-mix(in oklab, ${tint} 45%, transparent)`, background: `color-mix(in oklab, ${tint} 12%, transparent)` } : undefined}
          >
            {label}
          </span>
        )}
      </div>
      <pre className="flex-1 overflow-x-auto max-sm:!px-4 max-sm:!text-[12px]">{children}</pre>
    </figure>
  );
}

/** One line typed by the user at the Claude Code prompt. */
export function Prompt({ children }: { children: ReactNode }) {
  return (
    <>
      <span className="text-white/40">{"> "}</span>
      <span className="text-white">{children}</span>
      {"\n"}
    </>
  );
}

/** One line of Claude's reply. */
export function Reply({ children }: { children: ReactNode }) {
  return (
    <>
      <span className="text-white/50">{"⏺ "}</span>
      {children}
      {"\n"}
    </>
  );
}
