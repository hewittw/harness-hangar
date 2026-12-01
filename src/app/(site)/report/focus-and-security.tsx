import Link from "next/link";
import type { ReactNode } from "react";
import { ProseSection } from "@/components/prose/prose";

// Core report sections: how we built Hangar, by area of focus, and the security pass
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

function Area({ id, name, depth, summary, children }: { id: string; name: string; depth: string; summary: string; children: ReactNode }) {
  return (
    <div id={id} className="flex scroll-mt-32 flex-col gap-3 rounded-ds-lg border border-hairline bg-raised p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="ds-h3 text-ink">{name}</h3>
        <span className="ds-chip ds-chip-accent !h-6">{depth}</span>
      </div>
      <p className="text-ink">{summary}</p>
      {children}
    </div>
  );
}

/** A labeled split inside the Systems card; the second one draws a dividing line above it. */
function SystemsPart({ n, title, note, divider }: { n: string; title: string; note: string; divider?: boolean }) {
  return (
    <div className={divider ? "mt-5 border-t border-hairline-2 pt-5" : "mt-1"}>
      <span className="ds-label !text-accent">Part {n}</span>
      <p className="mt-1 text-[17px] font-semibold text-ink">{title}</p>
      <p className="text-[15px]">{note}</p>
    </div>
  );
}

const bullets = "flex list-disc flex-col gap-2 pl-5 marker:text-accent";
const steps = "flex list-decimal flex-col gap-3 pl-5 marker:font-semibold marker:text-accent";
const sub = "!mt-3 text-[16px] font-semibold text-ink";

/**
 * "Area of focus": the technologies, organized by the course's four areas of focus. Holistic Journey and Systems
 * go deepest; Design and AI are covered too. The Systems card is split in two: the software's own systems
 * (`systemsSoftware`, e.g. the Marketplace data) and the development systems we built (`systemsDev`: CI, deploys,
 * migrations, tests).
 */
export function TechSection({ n, systemsSoftware, systemsDev }: { n: string; systemsSoftware: ReactNode; systemsDev: ReactNode }) {
  return (
    <ProseSection n={n} id="area-of-focus" title="Area of focus: Holistic Journey">
      <p>
        Our area of focus is <b>Holistic Journey</b>: one new person&apos;s path from start to finish, with every step
        working on the live site, touching most of the course&apos;s topics. We went especially deep on <b>Systems</b>,
        the architecture that makes that path work and the pipeline we built to ship it, and we cover <b>Design</b> and{" "}
        <b>AI</b> as well. Below is how we did each, and which technologies did the work.
      </p>
      <p>
        <b>Stack:</b> Next.js 16 (App Router, Cache Components) and Tailwind 4 on Vercel; Clerk for sign-in and as the
        OAuth server; Supabase Postgres with row-level security; an MCP server built on <code>mcp-handler</code> and the MCP
        SDK, with zod checking every input; the Anthropic SDK for the AI guide; vitest and Playwright for tests; GitHub
        Actions for CI. The code is on <Ext href={REPO}>GitHub</Ext>.
      </p>

      <div className="flex flex-col gap-4">
        <Area
          id="focus-journey"
          name="Holistic Journey"
          depth="Main focus"
          summary="A new person goes from the home page to a working Claude Code setup in an empty folder, and every step runs on the live site. This is the path, step by step, with what makes each step work."
        >
          <ol className={steps}>
            <li>
              <b>Land on the home page.</b> One headline, one Get started button, and a plain-words explanation of what a
              harness is. The page is prerendered and cached, so it loads at once ({issue(23)}).
            </li>
            <li>
              <b>Sign up.</b> Clerk opens a sign-up window. On the first visit, the server gives the new account four
              ready-made harnesses, so the first install works before you have saved anything.
            </li>
            <li>
              <b>Get set up, step 1: connect Claude Code.</b> <Link href="/welcome" className={linkClass}>Get set up</Link>{" "}
              shows one command to paste: <code>claude mcp add --transport http --scope user hangar …/api/mcp</code>. It has
              nothing secret in it ({issue(25)}).
            </li>
            <li>
              <b>Step 2: sign in from Claude Code.</b> You type <code>/mcp</code> and choose Authenticate. Behind that is the
              full OAuth flow: Hangar&apos;s server answers 401 with a pointer to its discovery file, Claude Code finds Clerk
              as the sign-in server, registers itself, and opens the browser with PKCE. The MCP server then checks every
              token&apos;s signature, expiry and audience. When the first signed-in call arrives, the server records it, and
              the page, which re-checks every 4 seconds, moves on by itself ({issue(35)}, {pr(54)}).
            </li>
            <li>
              <b>Step 3: install a harness.</b> In an empty folder you run{" "}
              <code>/mcp__hangar__install-harness &quot;Product engineer&quot;</code>. The MCP prompt has Claude fetch the
              harness as a file tree and write <code>AGENTS.md</code>, skills, <code>.claude/settings.json</code> and{" "}
              <code>.mcp.json</code> on your computer. Nothing is written on the server except a record of the install, which
              finishes setup.
            </li>
            <li>
              <b>The rest of the loop.</b> Save the setup from any project (Claude collects it, distills rules, and the leak
              scan checks it), review it on the website, combine parts of several harnesses, write a skill, add things from
              the Marketplace, and share a harness with a link. When a harness you installed changes, Hangar says so ({issue(32)}, {issue(33)}).
            </li>
          </ol>
          <h4 className={sub}>How we checked the journey</h4>
          <ul className={bullets}>
            <li>
              Browser tests run the whole path with two real test users: setup from scratch, the OAuth step, then one user
              publishes a harness that the other finds and copies ({pr(58)}).
            </li>
            <li>
              An agent played a first-time visitor on phone and desktop. Each place it got stuck became an issue and was fixed
              ({issue(37)}).
            </li>
            <li>
              Our own run on a real laptop found one more snag: signing in to Claude Code with a different account than the
              one in the browser leaves setup waiting. Next step: show the signed-in email on step 2.
            </li>
          </ul>
        </Area>

        <Area
          id="focus-systems"
          name="Systems"
          depth="Main focus"
          summary="Under the pages: a data model whose rules live in the database, an MCP server as the main way in, four outside services, and the pipeline that tests and ships every change."
        >
          <SystemsPart n="1" title="The software's own systems" note="What runs when someone uses Hangar." />
          <h4 className={sub}>Architecture</h4>
          <ul className={bullets}>
            <li>
              <b>The MCP server (<code>/api/mcp</code>) is the main interface.</b> Claude can list, get, save, combine,
              update and delete harnesses, search the Marketplace, add from it, and record an install. It accepts an OAuth
              sign-in or a personal token, limits each token to 120 requests a minute, and answers 503 (&ldquo;try
              again&rdquo;) instead of 401 when Clerk can&apos;t be reached, so an outage doesn&apos;t sign you out.
            </li>
            <li>
              <b>The website is the dashboard:</b> Get set up, My harnesses, Combine, Write a skill, the Marketplace and
              sharing. Logic used by both the website and the MCP server lives in one shared library with unit tests.
            </li>
            <li>
              <b>Services:</b> Clerk (sign-in and OAuth), Supabase (Postgres), Vercel (hosting, CDN caching with tag-based
              refresh, so a Marketplace page is cached for a minute and cleared when a harness changes) and the Anthropic
              API.
            </li>
          </ul>

          <h4 className={sub}>Data model, with the rules in the database</h4>
          <ul className={bullets}>
            <li>
              <b>Tables:</b> harnesses and their parts (rules, skills, MCP servers, permissions, hooks, subagents), API tokens
              stored only as hashes, OAuth connections, installs, Marketplace saves, rate-limit counters and flags. Row-level
              security is on for every table.
            </li>
            <li>
              <b>Rules no code path can skip:</b> saving is one atomic database function; the storage cap and the rate limits
              are counted in the database; a trigger makes a shared harness private again when it changes; parts written by
              someone else keep their extra review through every combine and re-save; a revoked token can never come back ({pr(67)}).
            </li>
            <li>
              <b>Combining is safe by design:</b> every deny rule from every source carries over, so a combined harness is
              never less safe than what it came from, and same-named parts make you choose.
            </li>
          </ul>
          {systemsSoftware}
          <SystemsPart
            n="2"
            title="The development systems we built"
            note="The CI/CD pipeline and the checks that let a team of agents ship to a live site safely."
            divider
          />
          {systemsDev}
        </Area>

        <Area
          id="focus-design"
          name="Design"
          depth="Covered"
          summary="The TA praised the look of v1 and said the product was hard to understand. The final keeps the look and fixes the understanding."
        >
          <ul className={bullets}>
            <li>
              <b>One design system everywhere:</b> one type family with an expanded display face, a single brand gradient,
              light and dark themes and three color themes, and shared components on every page.
            </li>
            <li>
              <b>Plain words and an obvious next step.</b> &ldquo;Harness&rdquo; is explained the first time it appears,
              insider words were replaced, the header has a single Sign in button, and the Demo page is a short walkthrough
              ({issue(22)}, {issue(23)}, {issue(24)}).
            </li>
            <li>
              <b>Every state is designed:</b> loading skeletons, empty states, plain-words errors, a real 404 for unknown
              Marketplace links, and limits that say when they reset.
            </li>
            <li>
              <b>Accessible:</b> WCAG AA contrast in every theme, keyboard access with visible focus rings, focus returned
              after dialogs, and reduced motion respected. Every pull request was checked at 390 and 1440 pixels wide ({pr(50)}).
            </li>
          </ul>
        </Area>

        <Area
          id="focus-ai"
          name="AI"
          depth="Covered"
          summary="Hangar is a tool for an AI agent first, and it also calls a model itself."
        >
          <ul className={bullets}>
            <li>
              <b>Built for Claude Code.</b> The MCP tools and prompts are written for a model to read. Saving has Claude
              distill your instructions into short portable rules; the leak scan answers with fixes the model can follow;
              installing tells Claude what to ask and what to show you before writing anything that can run code.
            </li>
            <li>
              <b>An AI guide with tools</b> ({pr(51)}). Describe what you&apos;re building and Claude (Sonnet 5.5) proposes a
              harness from your parts and the Marketplace, with a reason for each. Its four tools,{" "}
              <code>list_my_harnesses</code>, <code>get_harness_parts</code>, <code>search_marketplace</code> and{" "}
              <code>propose_harness</code>, can only read; you edit the proposal and create it yourself.
            </li>
            <li>
              <b>Bounded:</b> at most 6 model calls of 32,000 tokens each, a 90-second deadline, 30 requests per person and
              300 for the whole site per day, and every proposal passes the leak scan.
            </li>
            <li>
              <b>Not done yet:</b> unit tests replay recorded model replies, but there are no evals against the live model.
              The guide turns on once the server has an Anthropic key with a spending limit.
            </li>
          </ul>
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
    <ProseSection n={n} id="security" title="Security review">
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
