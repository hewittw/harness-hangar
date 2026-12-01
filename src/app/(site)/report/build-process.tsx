import type { ReactNode } from "react";

// The engineering pipeline (GitHub Actions, branch rules, deploys, database changes, tests) and where the Marketplace
// content comes from. Facts checked against the repo, GitHub and the catalog on 2026-11-30.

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

const list = "flex list-disc flex-col gap-2 pl-5 marker:text-accent";

/** Inside the Systems card: CI and branch rules, deploys, database changes and tests. */
export function PipelineDetails() {
  return (
    <>
      <h4 className="!mt-3 text-[16px] font-semibold text-ink">GitHub Actions and branch rules</h4>
      <ul className={list}>
        <li>
          <b>One CI job, <code>check</code></b> (<Ext href={`${REPO}/blob/main/.github/workflows/check.yml`}>check.yml</Ext>),
          runs on every pull request and every push to <code>main</code>: a clean <code>npm ci</code>, then{" "}
          <code>npm run check</code>, which is ESLint, the TypeScript type check, the vitest unit tests and a full
          production build.
        </li>
        <li>
          <b>The same check runs before every push</b> through a husky <code>pre-push</code> hook, so a broken branch
          never reaches GitHub. When a stale local install made it fail during promotion, we updated the install instead of
          skipping the hook.
        </li>
        <li>
          <b><code>main</code> is protected.</b> It only accepts changes that pass <code>check</code>, and force pushes are
          blocked. The project&apos;s agent settings also deny <code>git push --force</code> and pushing straight to{" "}
          <code>main</code>.
        </li>
      </ul>

      <h4 className="!mt-3 text-[16px] font-semibold text-ink">Branches and deploys</h4>
      <ul className={list}>
        <li>
          <b>Two long-lived branches.</b> <code>main</code> is what&apos;s live. All final work went into <code>prod</code>{" "}
          through pull requests, so the live v1 kept working for testers the whole time.
        </li>
        <li>
          <b>Deploys are manual on purpose</b> (Vercel CLI, nothing deploys from git). First a preview deploy of{" "}
          <code>prod</code> behind Vercel&apos;s login for the owner to click through. Then <code>main</code> is
          fast-forwarded to <code>prod</code> and deployed to production with <code>vercel deploy --prod</code>, only with
          the owner&apos;s go-ahead.
        </li>
        <li>
          <b>Checked before promoting:</b> the full browser test suite on a production build, and every environment
          variable the new code needs compared, by name only, against what production has.
        </li>
        <li>
          <b>Rollback in one step:</b> Vercel can switch back to the previous deployment instantly, and the{" "}
          <Ext href={`${REPO}/tree/pre-final`}>pre-final</Ext> tag marks the last v1 commit.
        </li>
        <li>
          <b>Keys never touch the repo.</b> They live in Vercel&apos;s environment settings, and the working copy&apos;s
          local env file was removed before any upload.
        </li>
      </ul>

      <h4 className="!mt-3 text-[16px] font-semibold text-ink">Database changes on a live database</h4>
      <ul className={list}>
        <li>
          <b>Every change is a migration file in the repo</b> (<code>supabase/migrations/</code>), applied to Supabase
          through its MCP server.
        </li>
        <li>
          <b>Additive only.</b> The live v1 and the new version shared one database during the whole build, so no
          migration could break the old code: new columns, functions and triggers, never a rename or drop. For the biggest
          change we ran v1&apos;s code against the migrated database and drove its MCP server with a real token.
        </li>
        <li>
          <b>Rules are tested as a real user would hit them:</b> SQL run as the signed-in role inside a transaction that is
          rolled back, so nothing real changes.
        </li>
        <li>
          <b>Performance is checked too.</b> A review measured a save at the account limits taking 18&ndash;37 seconds
          (over the 8-second API timeout); rewriting the query brought it to about 0.1 seconds before it merged.
        </li>
      </ul>

      <h4 className="!mt-3 text-[16px] font-semibold text-ink">Tests</h4>
      <ul className={list}>
        <li>
          <b>819 unit tests</b> (vitest) for the shared logic: the leak scan, combining harnesses, install commands, the
          Marketplace search, rate limits, the AI guide&apos;s tools and the sign-in checks.
        </li>
        <li>
          <b>50 browser tests</b> (Playwright) sign in as two real test users through Clerk&apos;s testing tokens. They run
          setup from scratch, call the MCP server, publish as one user and copy as the other, and confirm one account can
          never read or write another&apos;s harnesses.
        </li>
        <li>
          <b>Database tests</b> for the sharing rules run against the real database when switched on, because they write
          to it.
        </li>
      </ul>

    </>
  );
}

/** For "How the final was built": how many agents could work at once without stepping on each other. */
export function AgentDetails() {
  return (
    <>
      <h3 className="ds-h3 !mt-4 text-ink">How the agents worked side by side</h3>
      <ul className={list}>
        <li>
          <b>Each worker had its own git worktree and its own dev server port</b> (31xx for builders, 32xx for verifiers),
          so many agents could build and check at once without touching each other&apos;s files.
        </li>
        <li>
          <b>Labels drove the loop:</b> <code>needs-verify</code> on every new pull request, then <code>verified</code> or{" "}
          <code>changes-requested</code> from the verifier, and issues grouped in four waves.
        </li>
        <li>
          <b>Verifiers were read-only</b> and got the issue and the code, never the builder&apos;s conclusions, so they
          checked the work instead of agreeing with it.
        </li>
        <li>
          <b>Hard rules every agent followed</b> (in <code>AGENTS.md</code>): never read or print env files, keep row-level
          security on every table, never weaken the leak scan, migrations additive only, and never merge to{" "}
          <code>main</code> or deploy production without the owner.
        </li>
      </ul>
    </>
  );
}

const SOURCES: [string, string][] = [
  ["anthropics/claude-plugins-official", "Anthropic's official plugin directory"],
  ["anthropics/skills", "Anthropic's skills, including Word, Excel, PowerPoint and PDF"],
  ["anthropics/claude-code", "example settings, hooks and the dev container"],
  ["modelcontextprotocol/servers", "the reference MCP servers"],
  ["VoltAgent/awesome-claude-code-subagents", "a large subagent collection"],
  ["wshobson/agents", "subagents and plugins"],
  ["obra/superpowers", "a popular skills library"],
  ["trailofbits/skills", "security skills and a hardened config"],
];

export function SourcesDetails() {
  return (
    <div id="marketplace-sources" className="flex scroll-mt-32 flex-col gap-3">
      <h4 className="!mt-3 text-[16px] font-semibold text-ink">Where the Marketplace content comes from</h4>
      <p>
        Everything in the Marketplace is real and can be installed today. Nothing is made up or a placeholder.
      </p>
      <ul className={list}>
        <li>
          <b>248 add-ons researched from their real sources</b> (<Ext href={`${REPO}/issues/27`}>issue #27</Ext>): 71 MCP
          tools, 58 plugins, 48 skills, 40 subagents, 18 hooks and 13 full setups, from 80 authors. An agent read each
          source page on the web and through the GitHub API, and dropped any link that didn&apos;t resolve. Every entry was
          checked on Nov 27, 2026.
        </li>
        <li>
          <b>159 are official</b>, meaning published by Anthropic or by the company behind the service: GitHub, Linear,
          Notion, Sentry, Stripe, Supabase, Vercel, Cloudflare, Hugging Face and AWS, among others. The other 89 come from
          well-known community authors, such as Trail of Bits, Matt Pocock and Jesse Vincent.
        </li>
        <li>
          <b>The biggest sources:</b>
          <ul className="mt-2 flex list-[circle] flex-col gap-1 pl-5">
            {SOURCES.map(([repo, what]) => (
              <li key={repo}>
                <Ext href={`https://github.com/${repo}`}>{repo}</Ext>: {what}
              </li>
            ))}
          </ul>
          A few MCP tools come straight from vendor docs instead (Claude Code&apos;s docs, Linear, Notion, Sentry, Stripe).
        </li>
        <li>
          <b>Credit stays with the authors.</b> Every card links to its source and names its author. The license is shown
          only where we saw it at the source (MIT, Apache-2.0, Creative Commons and others). Taglines and descriptions are
          written in our own words, not copied from READMEs.
        </li>
        <li>
          <b>Install steps are the real ones</b>, such as <code>claude mcp add</code> or <code>/plugin install</code>.
          Any key is a <code>{"${VAR}"}</code> placeholder, and a unit test runs every entry through the leak scan.
        </li>
        <li>
          <b>Community harnesses</b> are ones Hangar users shared themselves, after a review and a fresh leak scan.
        </li>
        <li>
          <b>The starter harnesses</b> every account gets (four basics and five starter packs) were written for Hangar.
        </li>
        <li>
          <b>What&apos;s new</b> lists 17 Claude Code updates taken from GitHub releases and Anthropic&apos;s own posts, each
          linked to its source.
        </li>
      </ul>
    </div>
  );
}
