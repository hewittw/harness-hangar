import Link from "next/link";
import type { ReactNode } from "react";
import { ProseSection } from "@/components/prose/prose";

// "How it turned out": what shipped, with a link to see each part on the live site, and what is still open.

const REPO = "https://github.com/hewittw/harness-hangar";
const linkClass = "font-semibold text-accent underline-offset-4 hover:underline";

type Feature = { href: string; name: string; signedIn?: boolean; what: ReactNode };

const FEATURES: Feature[] = [
  { href: "/", name: "Home", what: "What Hangar is in plain words, before and after, and one Get started button." },
  { href: "/demo", name: "Demo", what: "A short looping walkthrough of the core task: pick a harness, paste one line, get your setup." },
  {
    href: "/welcome",
    name: "Get set up",
    signedIn: true,
    what: "Three steps (connect Claude Code, sign in from it, install a harness) that move on by themselves.",
  },
  {
    href: "/library",
    name: "My harnesses",
    signedIn: true,
    what: "Your harnesses and every part inside them. Review what a save collected, edit, share with a link, or delete.",
  },
  {
    href: "/make",
    name: "Combine",
    signedIn: true,
    what: "Pick parts from several harnesses, by harness or by part type, and save a new one. The AI guide lives here.",
  },
  { href: "/skills/new", name: "Write a skill", signedIn: true, what: "A skill in three fields, leak-scanned when you save." },
  {
    href: "/marketplace",
    name: "Marketplace",
    what: "248 real add-ons plus harnesses people shared: one search box, collections, filters, endless scroll and saved hearts.",
  },
  { href: "/news", name: "What's new", what: "Recent Claude Code updates that could improve your harness, each linked to its source." },
  {
    href: "/connect",
    name: "Connect",
    signedIn: true,
    what: "How Claude Code is connected, the one-line setup command, and personal tokens as a fallback.",
  },
];

export function OutcomeSection({ n }: { n: string }) {
  return (
    <ProseSection n={n} id="how-it-turned-out" title="How it turned out">
      <p>
        The final version is live at <b>harness-hangar.vercel.app</b>. A new person can do the core task on it from start
        to finish: sign up, connect Claude Code, and install a full setup into an empty folder. Here is every part of the
        site, with a link to try it.
      </p>
      <ul className="flex flex-col gap-3">
        {FEATURES.map((f) => (
          <li key={f.href} className="flex flex-col gap-0.5 border-t border-hairline pt-3 first:border-t-0 first:pt-0">
            <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <Link href={f.href} className={linkClass}>
                {f.name} →
              </Link>
              {f.signedIn && <span className="ds-chip !h-6">Sign in to see</span>}
            </span>
            <span>{f.what}</span>
          </li>
        ))}
      </ul>
      <p>
        <b>Inside Claude Code</b>, Hangar adds two commands, <code>/mcp__hangar__install-harness</code> and{" "}
        <code>/mcp__hangar__save-harness</code>, and tools to list, get, combine, update and delete harnesses and to search
        and add from the Marketplace.
      </p>
      <p>
        <b>By the numbers:</b> 248 Marketplace add-ons from 80 authors, 819 unit tests, 50 browser tests, and every change
        shipped through a pull request and CI. The full list of changes since v1 is in{" "}
        <a href="#what-changed" className={linkClass}>What changed for the final</a>.
      </p>
      <p>
        <b>Still open:</b> moving a skill between harnesses (
        <a href={`${REPO}/issues/60`} className={linkClass} target="_blank" rel="noreferrer">
          #60
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
        ), a Disconnect button for Claude Code sign-ins, evals for the AI guide, and turning the guide on with an Anthropic
        key.
      </p>
    </ProseSection>
  );
}

/** A full-width break between the core report and the v1 and v2 history. */
export function PartBreak({ id, label, title, lede }: { id: string; label: string; title: string; lede: string }) {
  return (
    <div id={id} className="mt-10 flex scroll-mt-32 flex-col gap-3 border-t border-hairline-2 pt-10">
      <span className="ds-label !text-accent">{label}</span>
      <h2 className="ds-h2">{title}</h2>
      <p className="max-w-[62ch] text-[17px] leading-[1.7] text-ink-2">{lede}</p>
    </div>
  );
}
