import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ProsePage, ProseSection } from "@/components/prose/prose";

// One report for everyone curious how Hangar was made (it replaces the old About and Process pages, which redirect
// here). Linked from the footer, not the top nav. Later issues append to the "What changed" section.
export const metadata: Metadata = { title: "Project report · Hangar" };

const REPO = "https://github.com/hewittw/harness-hangar";

const linkClass = "font-semibold text-accent underline-offset-4 hover:underline";

function Status({ done, children }: { done?: boolean; children: ReactNode }) {
  return (
    <li className="flex flex-col gap-1 sm:flex-row sm:items-start sm:gap-3">
      <span className={`ds-label mt-1 w-28 shrink-0 whitespace-nowrap ${done ? "!text-ok" : ""}`}>{done ? "Done" : "In progress"}</span>
      <span>{children}</span>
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
      lede="What Hangar is, how it was built, what testing and grading showed us, our plan for what comes next, and what changed for the final version."
      actions={
        <>
          <a href="#what-changed" className="ds-btn ds-btn-brand ds-btn-lg">
            What changed for the final ↓
          </a>
          <a href={REPO} className="ds-btn ds-btn-glass ds-btn-lg" target="_blank" rel="noreferrer">
            GitHub repo <span aria-hidden>↗</span>
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </>
      }
    >
      <ProseSection n="01" title="What Hangar is">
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

      <ProseSection n="02" title="What works">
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
      </ProseSection>

      <ProseSection n="03" title="How it was built">
        <h3 className="ds-h3 text-ink">Stack</h3>
        <p>
          Next.js 16 (App Router) with Tailwind 4, Clerk for sign-in, Supabase (Postgres) for data, hosted on Vercel. The MCP
          server uses <code>mcp-handler</code> and the MCP SDK, input is validated with zod, unit tests run on vitest and
          browser tests on Playwright. The code is on{" "}
          <a href={REPO} className={linkClass} target="_blank" rel="noreferrer">
            GitHub
          </a>
          .
        </p>

        <h3 className="ds-h3 !mt-2 text-ink">Architecture</h3>
        <ul className="flex list-disc flex-col gap-2 pl-5 marker:text-accent">
          <li>
            <b>The MCP server at <code>/api/mcp</code> is the main interface.</b> Claude Code connects to it with a personal
            token and can list, get, save, combine, rename and delete harnesses. Installing writes nothing on the server: Claude
            gets a file tree back and writes the files locally.
          </li>
          <li>
            <b>The website is the dashboard</b>: sign in, connect Claude Code, browse your harnesses and combine them into new
            ones.
          </li>
          <li>
            <b>Supabase with row-level security</b> on every table, so no account can read another&apos;s harnesses. Tokens are
            stored only as hashes, and rate limits and a storage cap live in the database.
          </li>
          <li>
            <b>A leak scan</b> (<code>src/lib/scan.ts</code>) checks every upload before it reaches the database.
          </li>
        </ul>

        <h3 className="ds-h3 !mt-2 text-ink">Process</h3>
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

      <ProseSection n="04" title="What we saw in testing">
        <p>
          This comes from watching people actually use v1: where they got stuck, what confused them, and what they asked for.
        </p>
        <h3 className="ds-h3 !mt-2 text-ink">Still open after v1</h3>
        <ul className="flex list-disc flex-col gap-2 pl-5 marker:text-accent">
          <li>
            <b>The first install step still asks too much.</b> Testers didn&apos;t know what to type after{" "}
            <code>/mcp__hangar__install-harness</code>. Suggestions help, but a new person shouldn&apos;t have to choose
            anything to see it work.
          </li>
          <li>
            <b>People ran commands in the wrong folder</b>: inside an existing project, or in a folder synced to iCloud.
            Nothing told them they were in the wrong place.
          </li>
          <li>
            <b>Saving can&apos;t be reviewed on the website.</b> Claude now finds more skills and asks about missing ones, but
            the user can&apos;t see or edit the list of parts before it uploads.
          </li>
          <li>
            <b>The setup command shows the full secret token on screen</b>, so testers shared it by accident in screenshots.
            Copying a secret into a terminal is also the most confusing step of setup.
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

      <ProseSection n="05" id="v2-plan" title="Plan for v2">
        <p>Each item answers something we saw in testing or heard in grading.</p>

        <h3 className="ds-h3 !mt-2 text-ink">Fix first</h3>
        <ol className="flex list-decimal flex-col gap-2 pl-5 marker:font-semibold marker:text-accent">
          <li>
            <b>Sign in to Claude Code with OAuth instead of tokens.</b> One click in the browser, nothing to copy, nothing to
            leak in a screenshot.
          </li>
          <li>
            <b>Safer installs.</b> Check that the folder is empty (and not in iCloud) before writing, show a preview of every
            file, and offer undo.
          </li>
          <li>
            <b>Review saves on the website.</b> After Claude collects a setup, show the found skills, MCP servers and rules as a
            checklist where the user can add or remove items before it is stored.
          </li>
          <li>
            <b>Clearer first run.</b> Starter-pack cards show which packs are already loaded, and the install step names a
            harness by default instead of asking.
          </li>
          <li>
            <b>Full contrast on the gradient buttons</b> so every control meets accessibility guidelines.
          </li>
        </ol>

        <h3 className="ds-h3 !mt-4 text-ink">Add next</h3>
        <ul className="flex list-disc flex-col gap-2 pl-5 marker:text-accent">
          <li>
            <b>Write your own skills.</b> Describe what a skill should do, write or generate its <code>SKILL.md</code> and
            helper files, and add it to the harness you&apos;re building. New skills go through the same leak scan.
          </li>
          <li>
            <b>A public marketplace.</b> Publish harnesses, browse and install other people&apos;s, and share one with a link.
            Installs from strangers get a stronger review step before any hook or allow rule is written.
          </li>
          <li>
            <b>An AI guide on the website</b> that builds a harness from a description (&ldquo;a setup for my lab&apos;s Python
            projects&rdquo;) and surfaces new skills and MCP servers worth adding.
          </li>
          <li>
            <b>Updates for installed harnesses.</b> See what changed since you installed one and pull the new version.
          </li>
        </ul>

        <h3 className="ds-h3 !mt-4 text-ink">Later</h3>
        <ul className="flex list-disc flex-col gap-2 pl-5 marker:text-accent">
          <li>Support for Claude Desktop and other agents, not just Claude Code.</li>
          <li>Shared team collections, and a private &ldquo;exact copy&rdquo; mode that keeps project-specific details.</li>
        </ul>
      </ProseSection>

      <ProseSection n="06" title="Grader feedback on v1 (2026-11)">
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
      </ProseSection>

      <ProseSection n="07" id="what-changed" title="What changed for the final">
        <ul className="flex flex-col gap-3">
          <Status done>
            The header now has a single <b>Sign in</b> button. Once you&apos;re signed in, it turns into your account icon in
            the same spot (Sign out is in its menu). New users reach sign-up from the link inside the sign-in window.
          </Status>
          <Status done>
            The landing page headline now says what Hangar does in plain words: &ldquo;Your Claude setup, in every
            project.&rdquo; (it used to read &ldquo;Launch your whole Claude.&rdquo;). The line under it lists what a setup
            includes.
          </Status>
          <Status done>
            The top bar has the same shape signed in and signed out; signing in only adds items. &ldquo;Library&rdquo; is now{" "}
            <b>My harnesses</b>, &ldquo;Make&rdquo; is now <b>Combine</b>, and &ldquo;Demo guide&rdquo; is now <b>Demo</b>.
          </Status>
          <Status done>
            About and the process notes became this one <b>Project report</b>, linked from the footer instead of the top bar.
            The top bar is for using Hangar.
          </Status>
          <Status>The rest of the feedback above.</Status>
        </ul>
      </ProseSection>
    </ProsePage>
  );
}
