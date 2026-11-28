import type { ReactNode } from "react";
import { AI_HELP_SOON } from "@/lib/guide/protocol";

/**
 * The calm one-liner shown where the AI guide would be (Combine, Write a skill) when the server has
 * no Anthropic API key. It says what to do instead, so the page doesn't look broken.
 */
export function AiHelpSoon({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <p role="note" className={`flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[15px] leading-[1.5] text-ink-2 ${className}`}>
      <span className="ds-chip ds-chip-accent">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8" />
        </svg>
        {AI_HELP_SOON}
      </span>
      <span>{children}</span>
    </p>
  );
}
