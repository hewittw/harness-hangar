import Link from "next/link";
import type { ReactNode } from "react";
import { ProseSection } from "@/components/prose/prose";

// The two sections graders look for first: how Hangar meets each area of focus, and the security pass
// (what we checked, what we found, what we fixed). Facts here were checked against the code and the live
// database on 2026-11-30; update them if the code changes.

const REPO = "https://github.com/hewittw/harness-hangar";
const linkClass = "font-semibold text-accent underline-offset-4 hover:underline";

function Ext({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className={linkClass} target="_blank" rel="noreferrer">
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

const pr = (n: number) => <Ext href={`${REPO}/pull/${n}`}>PR #{n}</Ext>;
const issue = (n: number) => <Ext href={`${REPO}/issues/${n}`}>#{n}</Ext>;

function Area({ name, depth, summary, children }: { name: string; depth: string; summary: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-ds-lg border border-hairline bg-raised p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="ds-h3 text-ink">{name}</h3>
        <span className="ds-chip ds-chip-accent !h-6">{depth}</span>
      </div>
      <p className="text-ink">{summary}</p>
      <ul className="flex list-disc flex-col gap-2 pl-5 marker:text-accent">{children}</ul>
    </div>
  );
}

export function FocusSection({ n }: { n: string }) {
  return (
    <ProseSection n={n} id="focus" title="Areas of focus">
      <p>
        The course grades each project on one area of focus: Holistic Journey, Design, Systems or AI. Hangar was built to
        hold up under all four. Here is how it meets each one, with links to the work.
      </p>
      <div className="flex flex-col gap-4">
        <Area
          name="Holistic Journey"
          depth="Start to finish, live"
          summary="One new person can go from the home page to a working Claude Code setup in a new folder, and every step runs on the live site."
        >
          <li>
            <b>One clear path.</b> The home page has one button, Get started. Sign-up lands on{" "}
            <Link href="/welcome" className={linkClass}>Get set up</Link>, three steps with one thing to do in each: connect
            Claude Code, sign in from Claude Code, install your first harness. Each step moves on by itself when the server
            sees it happen ({issue(25)}, {issue(35)}).
          </li>
          <li>
            <b>Nothing to prepare.</b> Every account starts with four ready-made harnesses, so the first install works before
            you have saved anything. Connecting is one command with nothing secret in it; Claude Code signs in through the
            browser.
          </li>
          <li>
            <b>The rest of the loop works too:</b> save the setup from any project, review it on the website, combine parts of
            several harnesses, write a skill, find add-ons in the Marketplace, and share a harness with a link.
          </li>
          <li>
            <b>Tested the way a new person uses it.</b> Browser tests sign in as two real test users and run Get set up from
            scratch, then one publishes a harness that the other finds and copies ({pr(58)}). An agent also played a
            first-time visitor on phone and desktop; each place it got stuck became an issue and was fixed ({issue(37)}).
          </li>
        </Area>

        <Area
          name="Design"
          depth="Deep and refined"
          summary="The TA praised the look of v1 and said the product was hard to understand. The final keeps the look and fixes the understanding."
        >
          <li>
            <b>One design system everywhere</b>: one type family with an expanded display face, a single brand gradient,
            light and dark themes and three color themes, and shared components used by every page.
          </li>
          <li>
            <b>Plain words and an obvious next step.</b> Every page explains &ldquo;harness&rdquo; the first time it
            appears, insider words were replaced, and the header has a single Sign in button. The Demo page is a short
            walkthrough instead of a manual ({issue(22)}, {issue(23)}, {issue(24)}).
          </li>
          <li>
            <b>Every state is designed</b>: loading skeletons on each signed-in page, empty states (My harnesses, Saved,
            Community, search with no results), clear errors in plain words, a real 404 for unknown Marketplace links, and
            limits that say when they reset.
          </li>
          <li>
            <b>Accessible.</b> Every button, chip, link and form control meets WCAG AA contrast in light and dark mode and in
            every color theme. Every control can be reached by keyboard with a visible focus ring, dialogs return focus, and
            animation respects reduced motion ({pr(50)}).
          </li>
          <li>
            <b>Checked at 390 and 1440 pixels wide</b> by a separate verifier on every pull request, in light and dark mode.
          </li>
        </Area>

        <Area
          name="Systems"
          depth="Deep and refined"
          summary="Behind the pages: a data model with the rules in the database, an MCP server as the main interface, and four outside services."
        >
          <li>
            <b>The data model</b>: harnesses and their parts (rules, skills, MCP servers, permissions, hooks, subagents),
            hashed API tokens, OAuth connections, installs, Marketplace saves, and rate-limit counters. Every table has
            row-level security.
          </li>
          <li>
            <b>The important rules live in the database</b>, so no code path can skip them: saving is one atomic function,
            the storage cap and rate limits are counted in the database, changing a shared harness makes it private again
            (a trigger), and parts written by someone else keep their extra review through every combine and re-save (
            {pr(67)}).
          </li>
          <li>
            <b>The MCP server is the main interface.</b> Claude Code connects with OAuth (Clerk is the sign-in server, with
            client registration, PKCE and an audience check) or a personal token, and can list, get, save, combine, update,
            install and search. Install writes nothing on the server: Claude gets a file tree back and writes it locally.
          </li>
          <li>
            <b>Services</b>: Clerk (sign-in and OAuth), Supabase (Postgres), Vercel (hosting, CDN cache with tag
            revalidation) and the Anthropic API. When Clerk can&apos;t be reached, the MCP server says &ldquo;try again&rdquo;
            (503) instead of signing you out (401) ({pr(54)}).
          </li>
          <li>
            <b>Quality gates</b>: 819 unit tests and 50 browser tests; lint, types, tests and a production build run before
            every push and in CI. A slow database query found in review was cut from 18&ndash;37 seconds to about 0.1
            seconds before merge.
          </li>
        </Area>

        <Area
          name="AI"
          depth="Built for an agent, plus its own"
          summary="Hangar is a tool for an AI agent first, and it also calls a model itself."
        >
          <li>
            <b>Built for Claude Code.</b> The MCP tools and prompts are written for a model to read. Saving has Claude
            distill your instructions and memory into short, portable rules; the leak scan rejects keys, emails and home
            paths with instructions the model can follow to fix them; installing tells Claude what to ask and what to show
            you before writing anything that can run code.
          </li>
          <li>
            <b>An AI guide with tools</b> ({pr(51)}). On Combine you describe what you are building, and Claude proposes a
            harness from your parts and the Marketplace, with a reason for each part. It uses four tools:{" "}
            <code>list_my_harnesses</code>, <code>get_harness_parts</code>, <code>search_marketplace</code> and{" "}
            <code>propose_harness</code>. None of them can write; you edit the proposal and create it yourself.
          </li>
          <li>
            <b>Bounded on every axis</b>: at most 6 model calls and 32,000 tokens per call, a 90-second deadline, 30
            requests per person per day, and 300 a day for the whole site. Every proposal passes the leak scan.
          </li>
          <li>
            <b>Not done yet:</b> the guide has unit tests that replay recorded model replies, but no evals against the live
            model. It turns on once the server has an Anthropic key and a spending limit.
          </li>
        </Area>
      </div>
    </ProseSection>
  );
}

function Check({ item, result, children }: { item: string; result: string; children: ReactNode }) {
  return (
    <li className="flex flex-col gap-1.5 border-t border-hairline pt-4 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h4 className="text-[17px] font-semibold leading-snug text-ink">{item}</h4>
        <span className="ds-chip ds-chip-ok !h-6">{result}</span>
      </div>
      <p>{children}</p>
    </li>
  );
}

type Finding = { sev: "Medium" | "Low"; what: string; done: ReactNode };

const REVIEW_FINDINGS: Finding[] = [
  {
    sev: "Medium",
    what: "Combining a copied harness with your own, or re-saving it, dropped the extra review for hooks someone else wrote.",
    done: <>Fixed. The database remembers outside parts through every save path ({issue(56)}, {pr(67)}).</>,
  },
  {
    sev: "Medium",
    what: "Saving new parts into a shared harness made them public at once, with no warning.",
    done: <>Fixed. Any change makes it private again, and re-sharing runs the review and leak scan ({issue(57)}, {pr(67)}).</>,
  },
  {
    sev: "Low",
    what: "Copying a community harness on the website didn't mark it for review (the MCP path did).",
    done: <>Fixed ({pr(67)}).</>,
  },
  {
    sev: "Low",
    what: "Anyone could publish under a name like “Anthropic” or “Hangar team”.",
    done: <>Fixed. Reserved names are refused, including look-alike spellings ({pr(67)}).</>,
  },
  {
    sev: "Low",
    what: "The AI guide had a per-person cap but no cap for the whole site, so many accounts could multiply the cost.",
    done: <>Fixed. 300 runs a day for everyone together, and it fails closed ({pr(67)}).</>,
  },
  {
    sev: "Low",
    what: "The tokens table still had unused write grants from v1 (no exploit, because row-level security blocks them).",
    done: <>Fixed. Unused grants revoked ({pr(67)}).</>,
  },
  {
    sev: "Low",
    what: "A harness's owner could change it between the moment you look at it and the moment you copy it.",
    done: <>Accepted. The copy still gets the full stranger review before anything from it can run.</>,
  },
  {
    sev: "Low",
    what: "Text in community harnesses reaches Claude, so it could try prompt injection.",
    done: <>Accepted as inherent. The tools tell Claude to treat it as data, and anything that runs code needs your OK.</>,
  },
  {
    sev: "Low",
    what: "The image optimizer follows redirects from github.com avatar links.",
    done: <>Accepted. The allowed pattern is tight and only GitHub avatars use it.</>,
  },
];

export function SecuritySection({ n, fresh }: { n: string; fresh: ReactNode }) {
  return (
    <ProseSection n={n} id="security" title="Security pass">
      <p>
        What we checked, what we found, and what we fixed. The checklist was confirmed against the code and the live
        database on Nov 30.
      </p>

      <h3 className="ds-h3 !mt-2 text-ink">What we checked</h3>
      <ul className="flex flex-col gap-4">
        <Check item="Every route that reads or changes someone's data checks who's signed in" result="Yes">
          The MCP server accepts only a valid OAuth sign-in (signature, expiry, and that it was issued for Hangar&apos;s
          server) or an active personal token, and otherwise answers 401. The AI guide route answers 401 when signed out.
          All 19 server actions (the website&apos;s buttons and forms) check the signed-in user first. The only public routes are the Marketplace
          search (public catalog data only) and the OAuth discovery files.
        </Check>
        <Check item="Every Supabase table has a grant and row-level security" result="All 8 tables">
          Row-level security is on for all 8 tables. The 6 tables people use grant only what the app needs, and their
          policies let each account see only its own rows (shared harnesses show only their public-safe columns). The 2
          internal tables (rate-limit counters and flags) have no grants at all, so only the server can touch them. Writes
          to harness parts go through one database function, never straight to the table.
        </Check>
        <Check item="Keys stay out of the repository, and agents can't read .env files" result="Yes">
          The only env file in git is <code>.env.example</code>, with names and no values. Keys live in Vercel. The project
          settings deny agents <code>Read</code> on <code>.env</code> and <code>.env.*</code> in every folder, and{" "}
          <code>cat</code> on them in the shell. Personal
          tokens are stored only as hashes, and a leak scan rejects any upload that looks like a key, token, email or home
          folder path.
        </Check>
        <Check item="Calls to a model have a rate limit and a token cap" result="Yes">
          The AI guide allows 30 requests per person per day and 300 per day for the whole site, both counted in the
          database and failing closed. Each request is capped at 6 model calls of up to 32,000 tokens each and a 90-second
          deadline. The MCP server allows 120 requests a minute per token, and saving 60 times an hour. The Anthropic
          spending limit is set in the Anthropic console before the key is added.
        </Check>
      </ul>

      <h3 className="ds-h3 !mt-4 text-ink">What the reviews found, and what we fixed</h3>
      <p>
        <b>v1 review:</b> no high or medium problems. The two low ones were fixed: the token cap is now enforced in the
        database, and starter harnesses ask before fetching web pages.
      </p>
      <p>
        <b>Final review</b> ({issue(38)}): a read-only review of everything new (sharing, copying, the AI guide, OAuth)
        against the code and the live database rules. It found no high problems, 2 medium and 7 low. We fixed 6 and
        accepted 3, with the reasons below. The re-check of the fix also caught a slow database query for very large
        accounts, fixed before merge.
      </p>
      <ol className="flex list-decimal flex-col gap-3 pl-5 marker:font-semibold marker:text-accent">
        {REVIEW_FINDINGS.map((f) => (
          <li key={f.what}>
            <span className={`ds-chip !h-6 ${f.sev === "Medium" ? "ds-chip-accent" : ""}`}>{f.sev}</span> {f.what}{" "}
            <span className="text-ink">{f.done}</span>
          </li>
        ))}
      </ol>
      <p>
        <b>Sign-in review</b> ({pr(54)}): the verifier found that if Clerk was unreachable, Claude Code was told its sign-in
        was bad (401) and asked to sign in again. Fixed: an outage now answers 503 (&ldquo;try again&rdquo;), and only a
        real rejection answers 401.
      </p>
      {fresh}
    </ProseSection>
  );
}
