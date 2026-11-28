# Hangar final: plan and worker handbook

The final version is due at the fair on **Dec 1, 2026**. All work for it goes into the **`prod`** branch. `main` (the deployed v1) stays untouched until the owner decides to promote `prod`.

The work is tracked as GitHub issues in the milestone **"Final (Dec 1)"**. Each issue is handled by one dev worker. Verifier agents then check each PR independently before it is merged into `prod`.

## What we are fixing (the TA's v1 feedback, in short)

- The design, colors and fonts were praised. **Keep the look.**
- Clicking "Get started" landed on a page with a different top bar, and "Get started" and "Sign in" looked like the same button. *(Fixed in #21.)*
- The Demo guide was a long manual. The site itself should show the next step on screen. The TA missed the point of the site: the value has to be obvious in seconds.
- About read like homework instead of explaining what Hangar is.
- "What's my library?" and "what's a harness?": a typical person doesn't know these words.
- There were too many options and no obvious next step. Think about the new user: what's the value, and what's the one thing to do (like Google's search box)?

## Words we use

- **Harness** = your whole Claude Code setup: rules, skills, MCP tools, permissions, hooks and subagents. Define it in plain words the first time it appears on any page, for example: "a harness is your whole Claude Code setup: the rules, skills, tools and safety settings that make Claude work your way."
- Nav labels: **My harnesses** (route `/library`), **Combine** (route `/make`), **Write a skill**, **Marketplace**, **Demo**. **Routes don't change**, because links printed by the MCP server point at `/library/{id}` and `/connect`.
- Write for someone who has never used Claude Code. Use short sentences and active voice. Avoid jargon, or explain it.

## Worker handbook (every dev worker follows this)

1. **Repo:** `/Users/school/Developer/hangar`. Never work under `~/Documents` (it's iCloud-managed and evicts files).
2. **Your own worktree:**
   ```bash
   git -C ~/Developer/hangar fetch origin
   git -C ~/Developer/hangar worktree add ~/Developer/hangar-wt/issue-<N> -b issue-<N>-<slug> origin/prod
   cd ~/Developer/hangar-wt/issue-<N> && npm ci
   ln -s ~/Developer/hangar/.env.local .env.local   # symlink only; never cat/print/edit .env files
   ```
3. Read `AGENTS.md` (hard rules) and the relevant docs in `node_modules/next/dist/docs/`. This is Next.js 16 with Cache Components; APIs differ from older versions.
4. **Dev server:** use your own port, `npx next dev -p 31<NN>` where NN is the issue number zero-padded to 2 digits (for example, issue 7 → 3107). Stop it when you're done.
5. **Browser checks:**
   - Use headless Playwright **scripts** (`@playwright/test` is installed; write throwaway specs under `e2e/tmp-<N>/` or in your scratch dir, and don't commit them unless they are real tests). Do **not** use the shared Playwright/Chrome MCP browser, because other agents use it at the same time.
   - Check desktop (1440×900) and phone (390×844), and light and dark mode.
   - For signed-in pages, reuse `e2e/helpers.ts` and `e2e/global-setup.ts` (Clerk testing tokens).
   - Save screenshots outside the repo and list their paths in your report.
6. **Design:** reuse the design system (the `ds-*` classes in `src/app/globals.css`, `src/components/*`) and the patterns on the landing and library pages. No new UI libraries unless the issue says so. Respect `prefers-reduced-motion`. Every control must be keyboard-reachable with a visible focus ring.
7. **Database:**
   - Migrations go in `supabase/migrations/20261127HHMMSS_<name>.sql` (or `20261128…`). They must be **additive and backward compatible**, because production (`main`) uses the same database.
   - RLS stays on for every table. Apply migrations with the Supabase MCP `apply_migration` on project `oyadyvzvowtfsrdxtdcb`.
   - Never weaken `src/lib/scan.ts`. Anything a user can store or publish must pass the scan.
8. **Shared logic:** logic used by both the website and the MCP route goes in `src/lib/` with vitest unit tests.
9. **Commit often.** Make small, meaningful commits and push the branch regularly. End every commit message with:
   `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
10. **Before opening the PR:**
    - `npm run check` passes.
    - No changed file has NUL bytes: `tr -dc '\000' < f | wc -c` prints 0.
11. **PR:**
    - Open it into **`prod`** (`gh pr create --base prod`), titled `#<N> <title>`, with `Closes #<N>` in the body. The body lists what changed, how you verified it, screenshot paths, and anything not done.
    - End the body with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
    - Add the label `needs-verify`.
12. **Never** merge, deploy (`vercel`), push to `main`, or edit files outside your issue's scope without saying so in the PR. If another issue owns a file you must touch, keep the change minimal and call it out.
13. **When done,** remove your worktree (`git -C ~/Developer/hangar worktree remove ~/Developer/hangar-wt/issue-<N>`). Then report back: PR URL, summary, verification evidence, and open questions.

## Verifier handbook

- Verifiers are **read-only**: no commits, no pushes. Give them the PR, the issue and the code, not the dev worker's conclusions.
- Check out the PR in a separate worktree, `~/Developer/hangar-wt/verify-<PR>` (`gh pr checkout` inside it), with its own port `32<NN>`.
- Each verifier checks:
  - **Acceptance criteria:** each one in the issue is met.
  - **Correctness:** it works in a real (headless) browser at desktop and phone sizes.
  - **Plain language:** the TA test. Would a new user know what this is and what to do next?
  - **Security:** RLS, scan, auth on new routes.
  - **Accessibility:** contrast, keyboard, labels.
  - **Regressions:** nothing that used to work is broken.
- Post the result as a PR review comment with a verdict, **APPROVE** or **CHANGES**, plus a numbered list of concrete problems with file:line. Then set the label `verified` or `changes-requested` and remove `needs-verify`.

## Merge order

Merging into `prod` is coordinated by the dev lead. It happens after a PR is `verified` and CI passes. PRs are squash-merged, and the next PR rebases on `prod`.
