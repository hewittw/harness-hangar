import type { ReactNode } from "react";
import { CopyButton } from "@/components/copy-button";

/** The one command that connects Claude Code. No token in it: Claude Code signs in through the browser. */
export const connectCommand = (mcpUrl: string) => `claude mcp add --transport http --scope user hangar ${mcpUrl}`;

/**
 * The main way to connect, on /connect and step 1 of /welcome: copy one command with nothing secret in it.
 * `status` is an optional chip (for example "Connected"); `children` go under the command (the guide's "next" button).
 */
export function ConnectCommand({ mcpUrl, status, children }: { mcpUrl: string; status?: ReactNode; children?: ReactNode }) {
  const cmd = connectCommand(mcpUrl);
  return (
    <div className="ds-glow p-6 sm:p-7">
      <div className="relative">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="ds-label">Connect</span>
          {status ?? (
            <span className="ds-chip">
              <span className="ds-dot text-ink-3" /> Nothing secret to copy
            </span>
          )}
        </div>
        <h2 className="ds-h2 mt-5 !text-[clamp(24px,3vw,32px)]">Paste this into your terminal</h2>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-start">
          <pre className="ds-code min-w-0 flex-1 [overflow-wrap:anywhere] [word-break:normal]">{cmd}</pre>
          <CopyButton text={cmd} label="Copy command" />
        </div>
        <p className="ds-small mt-4 max-w-[60ch]">
          Press Enter. This adds Hangar to Claude Code for every folder on this computer. Then sign in once: in Claude Code, type{" "}
          <kbd className="ds-kbd">/mcp</kbd>, pick <span className="font-semibold text-ink">hangar</span> and choose{" "}
          <span className="font-semibold text-ink">Authenticate</span>. Your browser opens to sign in. There is no key to copy or
          keep safe.
        </p>
        {children}
      </div>
    </div>
  );
}

/** How to finish signing in from Claude Code. Shared by /connect and step 2 of /welcome. */
export function SignInSteps() {
  return (
    <ol className="space-y-3 text-[15px] text-ink-2">
      <li className="flex gap-3">
        <Num n={1} />
        <span>
          Type <code className="ds-mono rounded-ds-sm border border-hairline bg-sunken px-1.5 py-0.5 text-ink">claude</code> and press
          Enter to start Claude Code.
        </span>
      </li>
      <li className="flex gap-3">
        <Num n={2} />
        <span>
          Type <kbd className="ds-kbd">/mcp</kbd>, pick <span className="font-semibold text-ink">hangar</span> and choose{" "}
          <span className="font-semibold text-ink">Authenticate</span>.
        </span>
      </li>
      <li className="flex gap-3">
        <Num n={3} />
        <span>
          Claude Code opens your browser. Sign in to Hangar and click <span className="font-semibold text-ink">Allow</span>. Then go
          back to Claude Code.
        </span>
      </li>
    </ol>
  );
}

/** "Advanced: use a token instead": the old token flow, folded away for people who need it (no browser, scripts). */
export function TokenDisclosure({ activeTokens, children }: { activeTokens: number; children: ReactNode }) {
  return (
    <details className="ds-card group mt-5">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-[inherit] px-5 py-4 sm:px-6 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block font-semibold text-ink">Advanced: use a token instead</span>
          <span className="ds-small mt-0.5 block">
            {activeTokens
              ? `You have ${activeTokens} active token${activeTokens === 1 ? "" : "s"}. They keep working.`
              : "For computers where Claude Code can't open a browser. You copy a private key into the command instead."}
          </span>
        </span>
        <span
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-hairline bg-sunken text-ink-2 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
          aria-hidden
        >
          <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      </summary>
      <div className="border-t border-hairline p-4 sm:p-5">{children}</div>
    </details>
  );
}

function Num({ n }: { n: number }) {
  return (
    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-hairline-2 font-[family-name:var(--font-code)] text-[11.5px] text-ink-2" aria-hidden>
      {n}
    </span>
  );
}
