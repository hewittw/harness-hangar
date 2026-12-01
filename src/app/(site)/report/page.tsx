import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ProsePage, ProseSection } from "@/components/prose/prose";
import { CHANGE_GROUPS, IN_REVIEW_PRS, NOT_DONE, changeStatus, type Change } from "./changes";
import { FocusSection, SecuritySection } from "./focus-and-security";
import { PipelineDetails, SourcesSection } from "./build-process";
import { FRESH_REVIEW } from "./fresh-review";

// One report for everyone curious how Hangar was made (it replaces the old About and Process pages, which redirect
// here). Linked from the footer, not the top nav. The "What changed" list lives in ./changes.ts.
export const metadata: Metadata = { title: "Project report · Hangar" };

const REPO = "https://github.com/hewittw/harness-hangar";
const MILESTONE = `${REPO}/milestone/1?closed=1`;

// Counted with gh on 2026-11-28 (see the PR for #39). These counts include this PR (#70) and its own CHANGES round,
// because it will be merged. PR_COUNT also includes any PRs still in review (see IN_REVIEW_PRS in ./changes.ts).
const ISSUE_COUNT = 28;
const PR_COUNT = 22;
const CHANGES_ROUNDS = 15;
const PRS_WITH_CHANGES = 12;

const linkClass = "font-semibold text-accent underline-offset-4 hover:underline";

function Ext({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className={linkClass} target="_blank" rel="noreferrer">
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

function Shipped({ issues }: { issues: number[] }) {
  return (
    <span className="ml-2 inline-flex flex-wrap items-center gap-1.5 align-middle">
      <span className="ds-chip ds-chip-ok !h-6">Shipped</span>
      {issues.map((n) => (
        <Ext key={n} href={`${REPO}/issues/${n}`}>
          #{n}
        </Ext>
      ))}
    </span>
  );
}

function StatusChip({ c, later }: { c: Change; later?: boolean }) {
  if (later) return <span className="ds-chip">Not done yet</span>;
  return changeStatus(c) === "review" ? (
    <span className="ds-chip ds-chip-accent">In review</span>
  ) : (
    <span className="ds-chip ds-chip-ok">Done</span>
  );
}

function ChangeLinks({ c }: { c: Change }) {
  const links: ReactNode[] = [];
  for (const n of c.issues)
    links.push(
      <Ext key={`i${n}`} href={`${REPO}/issues/${n}`}>
        Issue #{n}
      </Ext>,
    );
  for (const n of c.prs)
    links.push(
      <Ext key={`p${n}`} href={`${REPO}/pull/${n}`}>
        PR #{n}
        {IN_REVIEW_PRS.has(n) ? " (open)" : ""}
      </Ext>,
    );
  for (const n of c.fixesIn ?? [])
    links.push(
      <Ext key={`f${n}`} href={`${REPO}/pull/${n}`}>
        Fixes in PR #{n}
        {IN_REVIEW_PRS.has(n) ? " (open)" : ""}
      </Ext>,
    );
  if (c.ledTo?.length)
    links.push(
      <span key="led">
        Led to{" "}
        {c.ledTo.map((n, i) => (
          <span key={n}>
            {i > 0 && ", "}
            <Ext href={`${REPO}/issues/${n}`}>#{n}</Ext>
          </span>
        ))}
      </span>,
    );
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1 text-[14.5px]">
      {links}
    </p>
  );
}

function ChangeItem({ c, later }: { c: Change; later?: boolean }) {
  return (
    <li className="flex flex-col gap-2 border-t border-hairline pt-5 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h4 className="text-[17px] font-semibold leading-snug text-ink">{c.title}</h4>
        <StatusChip c={c} later={later} />
      </div>
      <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[64px_1fr]">
        <dt className="ds-label mt-[7px]">Before</dt>
        <dd>{c.before}</dd>
        <dt className="ds-label mt-[7px]">Now</dt>
        <dd>{c.now}</dd>
      </dl>
      <ChangeLinks c={c} />
    </li>
  );
}

export default function ReportPage() {
  return (
    <ProsePage
      kicker="How Hangar was made"
      title={
        <>
          Project <span className="ds-brand-text">report</span>
        </>
      }
      lede="How Hangar meets each area of focus, how we built and shipped it, its security pass, what Hangar is, its stack, what testing and grading showed us, our plan for what comes next, and what changed for the final version."
      actions={
        <>
          <a href="#what-changed" className="ds-btn ds-btn-brand ds-btn-lg">
            What changed for the final ↓
          </a>
          <a href="#security" className="ds-btn ds-btn-glass ds-btn-lg">
            Security pass ↓
          </a>
          <a href={REPO} className="ds-btn ds-btn-glass ds-btn-lg" target="_blank" rel="noreferrer">
            GitHub repo <span aria-hidden>↗</span>
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </>
      }
    >
      <FocusSection n="01" />

      <ProseSection n="02" id="how-final-was-built" title="How we built it: GitHub, CI, deploys and the agent team">
        <p>
          The final was built from GitHub issues by a team of Claude Code agents, each with one job. All the work is in
          the <Ext href={MILESTONE}>Final (Dec 1) milestone</Ext>.
        </p>
        <ol className="flex list-decimal flex-col gap-2 pl-5 marker:font-semibold marker:text-accent">
          <li>
            <b>A dev lead wrote the issues.</b> It turned the TA&apos;s feedback and the v2 plan into one GitHub issue per
            change, each with clear steps and checks.
          </li>
          <li>
            <b>Dev workers built them in parallel.</b> Each worker agent took one issue in its own git worktree and its own
            dev server port, so workers could build at the same time without getting in each other&apos;s way. Each opened a pull request into a long-lived{" "}
            <code>prod</code> branch.
          </li>
          <li>
            <b>Separate verifiers reviewed every pull request.</b> A read-only verifier agent that never saw the
            worker&apos;s notes checked each one in a real browser on phone and desktop. It posted APPROVE or CHANGES with a
            numbered list of problems, and swapped the label. The worker fixed the list, and the fix was checked again before merging.
          </li>
          <li>
            <b>Merged only when green.</b> Pull requests were squash-merged into <code>prod</code> after CI passed (lint,
            types, unit tests, build). <code>main</code> stayed the live v1 the whole time, until <code>prod</code> was
            promoted on Nov 29. The tag <Ext href={`${REPO}/tree/pre-final`}><code className="!text-accent">pre-final</code></Ext> marks the last
            v1 commit on <code>main</code>, so we can roll back in one step.
          </li>
          <li>
            <b>Wave 4 checked the whole thing.</b> A security review of everything new, a fresh-eyes test where an agent
            played a first-time visitor, and end-to-end tests for the new flows. Each problem they found became a new issue
            and went through the same loop.
          </li>
        </ol>
        <p>
          <b>In numbers</b> (as of Nov 28): {ISSUE_COUNT} issues and {PR_COUNT} pull requests into <code>prod</code>
          {IN_REVIEW_PRS.size === 0
            ? " (this report's own pull request is the last of them)"
            : `, of which ${PR_COUNT - IN_REVIEW_PRS.size} are merged and ${IN_REVIEW_PRS.size} ${IN_REVIEW_PRS.size === 1 ? "is" : "are"} in review`}
          . Verifiers asked for
          changes {CHANGES_ROUNDS} times, on {PRS_WITH_CHANGES} of the pull requests. Every pull request was marked verified
          before it merged, except <Ext href={`${REPO}/pull/21`}>#21</Ext>, the first header fix, which came before this process started.
          Most fixes were re-checked by an independent verifier, with two exceptions. On{" "}
          <Ext href={`${REPO}/pull/45`}>#45</Ext>, the fix was merged without a posted re-check after its CHANGES round. On{" "}
          <Ext href={`${REPO}/pull/59`}>#59</Ext>, the dev lead re-checked the small fix instead of a fresh verifier.
          {" "}After that, the owner&apos;s last-day tweaks and fixes (<Ext href={`${REPO}/pull/71`}>#71</Ext> to{" "}
          <Ext href={`${REPO}/pull/75`}>#75</Ext>) went in through the same pull requests and CI, checked by the dev lead.
        </p>
        <PipelineDetails />
      </ProseSection>

      <ProseSection n="03" title="What Hangar is">
        <p>
          A <b>harness</b> is your whole Claude Code setup: the rules, skills, tools and safety settings that make Claude work
          your way. In files, that means the instructions in <code>CLAUDE.md</code>, memory notes, skills, MCP servers,
          permission rules and hooks, and subagents.
        </p>
        <p>
          After a few weeks with Claude Code, every project folder quietly fills up with these things, learned the hard way.
          Today that setup is stuck in the folder where you built it. Starting a new project means starting from zero, or
          copying files by hand and hoping nothing personal or secret comes along.
        </p>
        <p>
          Hangar makes a harness portable. It keeps all your harnesses in one place, lets you combine parts of several into a
          new one, and installs any of them into a fresh folder with one command.
        </p>
      </ProseSection>

      <ProseSection n="04" title="What works">
        <p>
          <b>Installing a harness is the core.</b> Every account starts with four ready-made basics (Product engineer, Landing
          page studio, Family calendar &amp; school and Research papers), and five optional starter packs add more for builders,
          web designers, parents, students and founders. Once Claude Code is connected, running{" "}
          <code>/mcp__hangar__install-harness</code> in an empty folder writes the whole setup: <code>AGENTS.md</code>, skills,
          settings with permissions and hooks, and MCP servers. Claude asks what the folder is for and shows you anything that
          can run code before writing it.
        </p>
        <p>
          <b>Building new harnesses is the second half.</b> On the Combine page you pick parts from any of your harnesses,
          either harness by harness or grouped by part type, and save the result as a new one. Every deny rule from a source
          comes along automatically, so a combined harness is never less safe than what it came from. Conflicts between
          same-named parts are shown so you choose which version to keep.
        </p>
        <p>
          <b>Saving your own works too.</b> In any project, <code>/mcp__hangar__save-harness</code> has Claude collect the
          setup, distill instructions and memory into short portable rules (dropping paths, names and project details), and
          show you exactly what will be uploaded. A leak scan on the server rejects anything that looks like a key, token,
          email or home-folder path, and tells Claude how to fix it.
        </p>
        <p>
          <b>New in the final.</b> Get set up walks a new user through connecting Claude Code, which now signs in through the
          browser with nothing secret to copy. The <Link href="/marketplace" className={linkClass}>Marketplace</Link> has 248
          real skills, tools and setups plus harnesses other people shared. You can{" "}
          <Link href="/skills/new" className={linkClass}>write a skill</Link> in three fields, review what a save collected,
          and share a harness with a link. An AI guide can build a harness from a description once the server has an
          Anthropic key. The full list is in <a href="#what-changed" className={linkClass}>What changed for the final</a>.
        </p>
      </ProseSection>

      <SourcesSection n="05" />

      <ProseSection n="06" title="Stack and architecture">
        <h3 className="ds-h3 text-ink">Stack</h3>
        <p>
          Next.js 16 (App Router, Cache Components) with Tailwind 4, Clerk for sign-in and OAuth, Supabase (Postgres) for
          data, hosted on Vercel. The MCP server uses <code>mcp-handler</code> and the MCP SDK, input is validated with zod,
          the AI guide uses the Anthropic SDK, unit tests run on vitest and browser tests on Playwright. The code is on{" "}
          <Ext href={REPO}>GitHub</Ext>.
        </p>

        <h3 className="ds-h3 !mt-2 text-ink">Architecture</h3>
        <ul className="flex list-disc flex-col gap-2 pl-5 marker:text-accent">
          <li>
            <b>The MCP server at <code>/api/mcp</code> is the main interface.</b> Claude Code connects by signing in through
            the browser (OAuth, with Clerk as the sign-in server). A personal token still works as a fallback. Claude can list,
            get, save, combine, rename and delete harnesses, search the Marketplace, add from it, and record an install.
            Installing writes nothing on the server: Claude gets a file tree back and writes the files locally.
          </li>
          <li>
            <b>The website is the dashboard</b>: get set up, browse and review your harnesses, combine them, write skills, shop
            the Marketplace and share a harness.
          </li>
          <li>
            <b>Supabase with row-level security</b> on every table, so no account can read another&apos;s harnesses. Shared
            harnesses are readable by anyone, but only their public-safe columns. Tokens are stored only as hashes, and rate
            limits and a storage cap live in the database.
          </li>
          <li>
            <b>A leak scan</b> (<code>src/lib/scan.ts</code>) checks every upload, every hand-written skill and every harness
            again right before it is shared.
          </li>
          <li>
            <b>The AI guide</b> (<code>/api/guide</code>) is optional. It can read your harnesses and the Marketplace and
            propose a harness or a skill, but it has no tools that write. It is off unless the server has an Anthropic key.
          </li>
        </ul>

        <h3 className="ds-h3 !mt-2 text-ink">Process for v1</h3>
        <ol className="flex list-decimal flex-col gap-2 pl-5 marker:font-semibold marker:text-accent">
          <li>
            <b>Proposal.</b> v1 would be a personal harness collection with combine and install, MCP first. A public
            marketplace, sharing and OAuth were saved for v2.
          </li>
          <li>
            <b>v1 build with parallel AI agent teams.</b> Claude Code agents worked in parallel under a dev lead, while a
            separate verify lead and its workers checked their work and sent back fixes.
          </li>
          <li>
            <b>Pull requests into a protected <code>main</code>.</b> Every change went through a PR (20 of them for v1). A
            pre-push hook and CI both run <code>npm run check</code> (lint, type check, unit tests and a production build), and{" "}
            <code>main</code> only accepts changes that pass.
          </li>
          <li>
            <b>End-to-end tests with Playwright</b> sign in as real test users, make a token on Connect, call the MCP server
            with it, and confirm one account can never read or write another&apos;s harnesses.
          </li>
          <li>
            <b>A security review</b> before submitting found no high or medium issues; the two low ones were fixed (the token
            cap is now enforced in the database, and starter harnesses ask before fetching web pages).
          </li>
          <li>
            <b>Design pass.</b> The first working version had all of the core pieces but almost no real interface, and that
            hurt the product more than any missing feature. So a design system came first (one type family with an expanded
            display face, a single brand gradient, light and dark themes, shared components), then every page was rebuilt on
            it and checked in both themes at phone and desktop sizes and against accessibility contrast rules.
          </li>
        </ol>
      </ProseSection>

      <ProseSection n="07" title="What we saw in testing">
        <p>
          This comes from watching people actually use v1: where they got stuck, what confused them, and what they asked for.
        </p>
        <h3 className="ds-h3 !mt-2 text-ink">Left open after v1</h3>
        <p>All four were fixed for the final.</p>
        <ul className="flex list-disc flex-col gap-2 pl-5 marker:text-accent">
          <li>
            <b>The first install step asked too much.</b> Testers didn&apos;t know what to type after{" "}
            <code>/mcp__hangar__install-harness</code>. Suggestions helped, but a new person shouldn&apos;t have had to choose
            anything to see it work.
            <Shipped issues={[25]} />
          </li>
          <li>
            <b>People ran commands in the wrong folder</b>: inside an existing project, or in a folder synced to iCloud.
            Nothing told them they were in the wrong place.
            <Shipped issues={[32]} />
          </li>
          <li>
            <b>Saving couldn&apos;t be reviewed on the website.</b> Claude found more skills and asked about missing ones, but
            the user couldn&apos;t see or edit the list of parts before it uploads.
            <Shipped issues={[32]} />
          </li>
          <li>
            <b>The setup command showed the full secret token on screen</b>, so testers shared it by accident in screenshots.
            Copying a secret into a terminal was also the most confusing step of setup.
            <Shipped issues={[35]} />
          </li>
        </ul>

        <h3 className="ds-h3 !mt-4 text-ink">Already fixed during v1 testing</h3>
        <ul className="flex list-disc flex-col gap-2 pl-5 marker:text-ok">
          <li>
            The install hint said <code>[name]</code> with no clue what to type. It&apos;s now <code>[harness]</code>, suggests
            your harness names, and Connect gives a ready-to-copy command for the simplest one.
          </li>
          <li>Saving missed skills installed for the whole computer or from plugins. It now searches those places and asks.</li>
          <li>After making a token, the page looked like nothing had happened. It now shows a Connected state.</li>
          <li>
            Combining many harnesses was hard to scan. The Combine page (then called Make) now has a &ldquo;by part type&rdquo;
            view.
          </li>
        </ul>
      </ProseSection>

      <ProseSection n="08" id="v2-plan" title="Plan for v2">
        <p>
          Each item answers something we saw in testing or heard in grading. Everything under Fix first and Add next shipped
          in the final; the links go to the issue for each.
        </p>

        <h3 className="ds-h3 !mt-2 text-ink">Fix first</h3>
        <ol className="flex list-decimal flex-col gap-2 pl-5 marker:font-semibold marker:text-accent">
          <li>
            <b>Sign in to Claude Code with OAuth instead of tokens.</b> One click in the browser, nothing to copy, nothing to
            leak in a screenshot.
            <Shipped issues={[35]} />
          </li>
          <li>
            <b>Safer installs.</b> Check that the folder is empty (and not in iCloud) before writing, show a preview of every
            file, and offer undo.
            <Shipped issues={[32]} />
          </li>
          <li>
            <b>Review saves on the website.</b> After Claude collects a setup, show the found skills, MCP servers and rules as a
            checklist where the user can add or remove items before it is stored.
            <Shipped issues={[32]} />
          </li>
          <li>
            <b>Clearer first run.</b> Starter-pack cards show which packs are already loaded, and the install step names a
            harness by default instead of asking.
            <Shipped issues={[25]} />
          </li>
          <li>
            <b>Full contrast on the gradient buttons</b> so every control meets accessibility guidelines.
            <Shipped issues={[28]} />
          </li>
        </ol>

        <h3 className="ds-h3 !mt-4 text-ink">Add next</h3>
        <ul className="flex list-disc flex-col gap-2 pl-5 marker:text-accent">
          <li>
            <b>Write your own skills.</b> Describe what a skill should do, write or generate its <code>SKILL.md</code> and
            helper files, and add it to the harness you&apos;re building. New skills go through the same leak scan.
            <Shipped issues={[30]} />
          </li>
          <li>
            <b>A public marketplace.</b> Publish harnesses, browse and install other people&apos;s, and share one with a link.
            Installs from strangers get a stronger review step before any hook or allow rule is written.
            <Shipped issues={[29, 33]} />
          </li>
          <li>
            <b>An AI guide on the website</b> that builds a harness from a description (&ldquo;a setup for my lab&apos;s Python
            projects&rdquo;) and surfaces new skills and MCP servers worth adding.
            <Shipped issues={[34]} />
          </li>
          <li>
            <b>Updates for installed harnesses.</b> See what changed since you installed one and pull the new version.
            <Shipped issues={[32]} />
          </li>
        </ul>

        <h3 className="ds-h3 !mt-4 text-ink">Later</h3>
        <ul className="flex list-disc flex-col gap-2 pl-5 marker:text-accent">
          <li>Support for Claude Desktop and other agents, not just Claude Code.</li>
          <li>Shared team collections, and a private &ldquo;exact copy&rdquo; mode that keeps project-specific details.</li>
        </ul>
      </ProseSection>

      <ProseSection n="09" title="Grader feedback on v1 (2026-11)">
        <ul className="flex list-disc flex-col gap-2 pl-5 marker:text-accent">
          <li>
            <b>The design, colors and fonts were praised.</b>
          </li>
          <li>
            <b>Signing up dropped them on a page with a different top bar.</b>
          </li>
          <li>
            <b>&ldquo;Get started&rdquo; and &ldquo;Sign in&rdquo; looked like the same button.</b>
          </li>
          <li>
            <b>The Demo guide was long.</b> The site itself should show the next step on screen instead; a short video was
            suggested.
          </li>
          <li>
            <b>About read like homework</b> rather than a product page.
          </li>
          <li>
            <b>&ldquo;Library&rdquo; was unclear</b> as a name.
          </li>
          <li>
            <b>Too many options with no obvious next step.</b>
          </li>
          <li>
            <b>A typical person wouldn&apos;t know what a &ldquo;harness&rdquo; is.</b>
          </li>
          <li>
            <b>Think about the new-user experience and the value proposition.</b> The example was Google: one obvious thing to
            do.
          </li>
        </ul>
        <p>
          Each point has an answer under <a href="#ta-fixes" className={linkClass}>TA feedback fixes</a> in the next section.
        </p>
      </ProseSection>

      <ProseSection n="10" id="what-changed" title="What changed for the final">
        <p>
          One item per issue in the{" "}
          <Ext href={MILESTONE}>Final (Dec 1) milestone</Ext>. Each says what you saw before and what is different now, and
          links to its GitHub issue and pull request. &ldquo;In review&rdquo; means the change is built; it is being
          reviewed and is not merged yet.
        </p>
        {CHANGE_GROUPS.map((g) => (
          <div key={g.id} id={g.id} className="flex scroll-mt-32 flex-col gap-4">
            <h3 className="ds-h3 !mt-4 text-ink">{g.title}</h3>
            <p>{g.lede}</p>
            <ul className="flex flex-col gap-5">
              {g.items.map((c) => (
                <ChangeItem key={c.title} c={c} />
              ))}
            </ul>
          </div>
        ))}
        <div id="not-done" className="flex scroll-mt-32 flex-col gap-4">
          <h3 className="ds-h3 !mt-4 text-ink">Not done yet</h3>
          <ul className="flex flex-col gap-5">
            {NOT_DONE.map((c) => (
              <ChangeItem key={c.title} c={c} later />
            ))}
          </ul>
        </div>
      </ProseSection>

      <SecuritySection n="11" fresh={FRESH_REVIEW} />


      <ProseSection n="12" id="demo-video" title="Demo video">
        <p>
          The demo is embedded at the top of the <Link href="/demo" className={linkClass}>Demo page</Link>. The real video is
          on its way. Until then, the same spot plays a short animated walkthrough: pick a harness, paste one line into
          Claude Code, and the new folder gets your whole setup.
        </p>
      </ProseSection>
    </ProsePage>
  );
}
