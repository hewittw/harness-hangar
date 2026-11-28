import type { Metadata } from "next";
import { ProsePage, ProseSection } from "@/components/prose/prose";

// Unlinked on purpose: this page is for the course instructor and TA, so nothing in the site points here
// and search engines are asked not to index it.
export const metadata: Metadata = {
  title: "Process · Hangar",
  robots: { index: false, follow: false },
};

const REPO = "https://github.com/hewittw/harness-hangar";
const LIVE = "https://harness-hangar.vercel.app";

const linkClass = "font-semibold text-accent underline-offset-4 hover:underline";

export default function ProcessPage() {
  return (
    <ProsePage
      kicker="Process notes for the course staff"
      title={
        <>
          How Hangar <span className="ds-brand-text">was made.</span>
        </>
      }
      lede="What Hangar is, how it was built, what testing and grading showed us, and what is changing for the final version."
      actions={
        <>
          <a href={REPO} className="ds-btn ds-btn-brand ds-btn-lg" target="_blank" rel="noreferrer">
            GitHub repo ↗
          </a>
          <a href={LIVE} className="ds-btn ds-btn-glass ds-btn-lg">
            Live site
          </a>
        </>
      }
    >
      <ProseSection n="01" title="What Hangar is">
        <p>
          A <b>harness</b> is everything around Claude Code that makes it work the way you like: the instructions, memory, skills,
          MCP tools, permissions and hooks, and subagents in a project.
        </p>
        <p>
          The problem: that setup is stuck in the folder where you built it. Starting a new project means starting from zero, or
          copying files by hand and hoping nothing personal or secret comes along. Hangar keeps a library of your harnesses, lets
          you mix parts of several into a new one, and installs any of them into a fresh folder with one command.
        </p>
      </ProseSection>

      <ProseSection n="02" title="How it was built">
        <h3 className="ds-h3 text-ink">Stack</h3>
        <p>
          Next.js 16 (App Router) with Tailwind 4, Clerk for sign-in, Supabase (Postgres) for data, hosted on Vercel. The MCP
          server uses <code>mcp-handler</code> and the MCP SDK, input is validated with zod, unit tests run on vitest and browser
          tests on Playwright.
        </p>

        <h3 className="ds-h3 !mt-2 text-ink">Architecture</h3>
        <ul className="flex list-disc flex-col gap-2 pl-5 marker:text-accent">
          <li>
            <b>The MCP server at <code>/api/mcp</code> is the main interface.</b> Claude Code connects to it with a personal token
            and can list, get, save, compose, rename and delete harnesses. Installing writes nothing on the server: Claude gets a
            file tree back and writes the files locally.
          </li>
          <li>
            <b>The website is the dashboard</b>: sign in, connect Claude Code, browse your library and compose new harnesses on
            the Make page.
          </li>
          <li>
            <b>Supabase with row-level security</b> on every table, so no account can read another&apos;s harnesses. Tokens are
            stored only as hashes, and rate limits and a storage cap live in the database.
          </li>
          <li>
            <b>A leak scan</b> (<code>src/lib/scan.ts</code>) checks every upload before it reaches the database and rejects
            anything that looks like a key, token, email address or home-folder path, telling Claude how to fix it.
          </li>
        </ul>

        <h3 className="ds-h3 !mt-2 text-ink">Process</h3>
        <ol className="flex list-decimal flex-col gap-2 pl-5 marker:font-semibold marker:text-accent">
          <li>
            <b>Proposal.</b> v1 would be a personal harness library with compose and install, MCP first. A public marketplace,
            sharing and OAuth were saved for v2.
          </li>
          <li>
            <b>v1 build with parallel AI agent teams.</b> Claude Code agents worked in parallel under a dev lead, while a separate
            verify lead and its workers checked their work and sent back fixes.
          </li>
          <li>
            <b>Pull requests into a protected <code>main</code>.</b> Every change went through a PR (20 of them for v1). A
            pre-push hook and CI both run <code>npm run check</code> (lint, type check, unit tests and a production build), and{" "}
            <code>main</code> only accepts changes that pass.
          </li>
          <li>
            <b>End-to-end tests with Playwright</b> sign in as real test users, make a token on Connect, call the MCP server with
            it, and confirm one account can never read or write another&apos;s harnesses.
          </li>
          <li>
            <b>A security review</b> before submitting found no high or medium issues; the two low ones were fixed (the token cap
            is now enforced in the database, and starter harnesses ask before fetching web pages).
          </li>
          <li>
            <b>Design pass.</b> A design system was built first, then every page was rebuilt on it and checked in light and dark
            themes at phone and desktop sizes.
          </li>
        </ol>
      </ProseSection>

      <ProseSection n="03" title="Testing and feedback">
        <h3 className="ds-h3 text-ink">What we saw in testing: still open</h3>
        <ul className="flex list-disc flex-col gap-2 pl-5 marker:text-accent">
          <li>
            <b>The first install step still asks too much.</b> Testers didn&apos;t know what to type after{" "}
            <code>/mcp__hangar__install-harness</code>. Suggestions help, but a new person shouldn&apos;t have to choose anything
            to see it work.
          </li>
          <li>
            <b>People ran commands in the wrong folder</b>: inside an existing project, or in a folder synced to iCloud. Nothing
            told them they were in the wrong place.
          </li>
          <li>
            <b>Saving can&apos;t be reviewed on the website.</b> Claude now finds more skills and asks about missing ones, but the
            user can&apos;t see or edit the list of parts before it uploads.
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
          <li>Composing from many harnesses was hard to scan. Make now has a &ldquo;by part type&rdquo; view.</li>
        </ul>
      </ProseSection>

      <ProseSection n="04" title="Plan for v2">
        <h3 className="ds-h3 text-ink">Fix first</h3>
        <ol className="flex list-decimal flex-col gap-2 pl-5 marker:font-semibold marker:text-accent">
          <li>
            <b>Sign in to Claude Code with OAuth instead of tokens.</b> One click in the browser, nothing to copy, nothing to leak
            in a screenshot.
          </li>
          <li>
            <b>Safer installs.</b> Check that the folder is empty (and not in iCloud) before writing, show a preview of every file,
            and offer undo.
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
            <b>Write your own skills in Make.</b> Describe what a skill should do, write or generate its <code>SKILL.md</code> and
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
          <li>Shared team libraries, and a private &ldquo;exact copy&rdquo; mode that keeps project-specific details.</li>
        </ul>
      </ProseSection>

      <ProseSection n="05" title="Grader feedback on v1 (2026-11)">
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
            <b>Think about the new-user experience and the value proposition.</b> The example was Google: one obvious thing to do.
          </li>
        </ul>

        <h3 className="ds-h3 !mt-4 text-ink">What changed for the final</h3>
        <ul className="flex flex-col gap-2">
          <li className="flex items-start gap-3">
            <span className="ds-label mt-1 w-28 shrink-0 whitespace-nowrap !text-ok">Done</span>
            <span>
              The header now has a single <b>Sign in</b> button. Once you&apos;re signed in, it turns into your account icon in
              the same spot (Sign out is in its menu). New users reach sign-up from the link inside the sign-in window.
            </span>
          </li>
          <li className="flex items-start gap-3">
            <span className="ds-label mt-1 w-28 shrink-0 whitespace-nowrap !text-ok">Done</span>
            <span>
              The landing page headline now says what Hangar does in plain words: &ldquo;Your Claude setup, in every
              project.&rdquo; (it used to read &ldquo;Launch your whole Claude.&rdquo;). The line under it lists what a setup
              includes and ends with &ldquo;All your harnesses in one place.&rdquo;
            </span>
          </li>
          <li className="flex items-start gap-3">
            <span className="ds-label mt-1 w-28 shrink-0 whitespace-nowrap">In progress</span>
            <span>The rest of the feedback above.</span>
          </li>
        </ul>
      </ProseSection>

      <ProseSection n="06" title="Links">
        <ul className="flex list-disc flex-col gap-2 pl-5 marker:text-accent">
          <li>
            Repo:{" "}
            <a href={REPO} className={linkClass} target="_blank" rel="noreferrer">
              {REPO.replace("https://", "")}
            </a>
          </li>
          <li>
            Live site:{" "}
            <a href={LIVE} className={linkClass}>
              {LIVE.replace("https://", "")}
            </a>
          </li>
        </ul>
      </ProseSection>
    </ProsePage>
  );
}
