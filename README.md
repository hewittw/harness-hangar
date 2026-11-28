# Hangar

Hangar stores your Claude Code harnesses so you can reuse them. A harness is your whole Claude Code setup: the rules, skills, tools and safety settings that make Claude work your way. In files, that means rules from CLAUDE.md and memory, skills, subagents, MCP servers, permissions and hooks. You save a harness from a project you like, mix parts of saved harnesses into a new one, find more in the Marketplace, and install any of them into a new folder. Claude Code talks to Hangar through an MCP server. The website is where you get set up, browse and review your harnesses, combine them, write skills and shop the Marketplace.

Live: https://harness-hangar.vercel.app

## How to use it

1. **Connect.** Sign in and follow **Get set up** (`/welcome`). It shows one command to run once in your terminal:

   ```bash
   claude mcp add --transport http --scope user hangar https://harness-hangar.vercel.app/api/mcp
   ```

   The command has nothing secret in it. In Claude Code, run `/mcp`, pick `hangar`, choose **Authenticate**, then sign in and click **Allow** in the browser (OAuth, with Clerk as the authorization server). `--scope user` makes Hangar available in every folder. Get set up checks itself off when Claude Code first reaches Hangar.

   **Token fallback.** `/connect` (also in the account menu) has "Advanced: use a token instead". It makes an `hk_` token, shown once, and gives the same command with `--header "Authorization: Bearer hk_..."`. You can revoke tokens there.

2. **Save.** In a project whose setup you like, run `/mcp__hangar__save-harness`. Claude collects the harness, turns CLAUDE.md, AGENTS.md and memory into short portable rules, shows you what will be uploaded, and calls `save_harness` after you confirm. The reply links to `/library/<id>/review`, where you can untick parts and edit rules before you rely on it.

3. **Combine.** Make a new harness from parts of saved ones. Use the Combine page (`/make`), or ask Claude to use the `compose_harness` tool. Every deny permission from each source harness is always included. If two sources have a part with the same kind and name but different contents, you pick which one to keep. With an Anthropic key on the server, the AI guide on Combine builds a harness from a description.

4. **Write a skill.** `/skills/new` has three fields, a live `SKILL.md` preview and examples. The leak scan runs as you type. With the AI guide on, "Draft with Claude" fills the fields from one line.

5. **Shop the Marketplace.** `/marketplace` searches 248 checked skills, MCP tools, subagents, plugins, hooks and full setups, plus harnesses other users shared. Add an item to one of your harnesses, or copy a shared harness. In Claude Code, ask Claude to use `search_marketplace` and `add_from_marketplace`.

6. **Share.** On a harness page, **Share to Marketplace** re-runs the leak scan, lists exactly what becomes public, and gives you a link at `/marketplace/h/<slug>`. Changing a shared harness makes it private again until you share it again (PR #67, in review).

7. **Install.** In an empty folder, run `/mcp__hangar__install-harness "<harness>"`. Claude calls `get_harness`, checks that the folder is empty and not synced to iCloud, previews every file, backs up anything it replaces and prints an undo command. The files are `AGENTS.md`, `CLAUDE.md`, `.claude/skills/`, `.claude/agents/`, `.claude/settings.json`, `.mcp.json`, hook scripts and `.claude/hangar.json`. Hooks, allow rules and MCP commands need your yes, and parts written by someone else get a stronger review. Claude then calls `record_install`. Run the same command again later to update: Claude shows what's new, changed and removed.

## Routes

| Route | What it is |
|---|---|
| `/` | Home page |
| `/welcome` | Get set up: the three-step first run |
| `/connect` | Connect Claude Code: the OAuth command, plus the token fallback and revoking tokens |
| `/library`, `/library/[id]` | My harnesses, and one harness (install box, edit skills, share) |
| `/library/[id]/review` | Review what a save collected |
| `/library/starters` | Optional starter packs |
| `/make` | Combine harnesses (and the AI guide) |
| `/skills/new`, `/skills/edit` | Write a skill, edit a skill |
| `/marketplace` | The Marketplace: search, collections, endless scroll |
| `/marketplace/[slug]` | One catalog item |
| `/marketplace/h/[slug]` | One harness a user shared |
| `/news` | What's new: Claude Code news worth adding to your harness |
| `/demo` | Demo: the demo video slot (an animated walkthrough until the video is in) |
| `/report` | Project report for course staff (footer link) |
| `/api/mcp` | The MCP server |
| `/api/guide` | The AI guide (signed in; needs `ANTHROPIC_API_KEY`) |
| `/api/marketplace` | Marketplace search, used by the shop's endless scroll |
| `/.well-known/oauth-protected-resource`, `/.well-known/oauth-authorization-server` | OAuth metadata for Claude Code |

`/about` and `/process` redirect to `/report`.

## MCP tools and prompts

| Tool | What it does |
|---|---|
| `save_harness` | Save a harness after the leak scan; returns the review link |
| `list_harnesses` | List your harnesses with a plain summary of their parts |
| `get_harness` | Get the files to install, the safety steps, and an update diff when passed `installed` |
| `record_install` | Record an install after every file is written |
| `compose_harness` | Combine parts of saved harnesses into a new one |
| `update_harness` | Rename or change the description |
| `delete_harness` | Delete a harness (needs `confirm: true`, and Claude asks you first) |
| `search_marketplace` | Search the catalog and shared harnesses (read-only, results are marked as third-party data) |
| `add_from_marketplace` | Add a catalog item to a harness, or copy a shared harness |

Prompts: `save-harness`, `install-harness`.

## Architecture

```
Claude Code
   |  HTTP, Authorization: Bearer <Clerk OAuth token> or hk_...
   v
/api/mcp  (src/app/api/mcp/route.ts, src/lib/mcp-auth.ts)
   |  OAuth token checked by Clerk, or hk_ token hashed and looked up in api_tokens -> Clerk user id
   v
src/lib: scan.ts (leak scan), compose.ts (merge rules), install.ts (file tree),
         install-safety.ts, marketplace/, skills.ts, guide/
   |
   v
src/lib/server/store.ts  (service-role client, every query filtered by user_id)
   |
   v
Supabase Postgres  (RLS on every table)
   ^
   |  Clerk session token (RLS applies)
   |
Pages: /welcome, /connect, /library, /make, /skills, /marketplace  (src/lib/server/user-db.ts)
   ^
   |  Clerk sign-in (src/proxy.ts runs clerkMiddleware; /api/mcp is skipped)
   |
Browser
```

Notes:

- Pages read data with the signed-in user's Clerk session token, so RLS applies.
- Making and revoking tokens and deleting harnesses also go through the Clerk session token.
- Signed-in users cannot insert or update harness rows directly. Only the server writes them, after the leak scan.
- The compose action on `/make` uses the same `store.ts` code as the MCP tool. That code uses the service-role key and filters every query by the Clerk user id.
- Install writes nothing on the server. `get_harness` returns a file tree and Claude writes the files locally.
- Shared harnesses are read through the anon role, which can see only public rows and only their public-safe columns.
- The Marketplace catalog is a checked JSON file (`src/data/marketplace/catalog.json`), loaded by `src/lib/marketplace/catalog.ts`. `/news` fetches the Claude Code changelog on the server and caches it for 6 hours.
- The AI guide (`/api/guide`, `src/lib/guide/`) has read-only tools and returns proposals only. The website re-checks a proposal before it creates anything. Each user gets 30 guide requests a day.

## Local development

Copy `.env.example` to `.env.local` and fill in the values. Never commit real values. Variable names:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SECRET_KEY`
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
- `CLERK_SECRET_KEY`
- `NEXT_PUBLIC_CLERK_SIGN_IN_URL`
- `NEXT_PUBLIC_CLERK_SIGN_UP_URL`

Optional:

- `ANTHROPIC_API_KEY` turns on the AI guide on Combine and Write a skill. Without it, those pages say "AI help is coming soon" and everything else works.
- `NEXT_PUBLIC_SITE_URL` sets the origin used in links the MCP tools return. Without it, preview deployments use their own branch URL, production uses Vercel's production URL, and local dev uses `http://localhost:$PORT` (default 3000).
- `E2E_BASE_URL`, `E2E_PORT`, `E2E_CLERK_USER_A_EMAIL` and `E2E_CLERK_USER_B_EMAIL` are for the end-to-end tests (see below).

Clerk is also the OAuth server for Claude Code. The instance needs dynamic client registration and the `aud` claim turned on.

Supabase needs Clerk set up as a third-party auth provider so RLS can read the Clerk user id (`auth.jwt() ->> 'sub'`). The schema is in `supabase/migrations/`.

```bash
npm install
npm run dev     # http://localhost:3000
npm run check   # lint, typecheck, tests, build
```

### Tests

```bash
npm test          # vitest unit tests (scan, compose, install, marketplace, guide, skills, ...)
npm run check     # lint, typecheck, unit tests and production build
```

### End-to-end tests

```bash
npx playwright install chromium   # once
npm run e2e:users                 # once: creates Clerk test users A and B, prints their ids
npm run test:e2e                  # starts `next dev` on port 3100 (E2E_PORT) and runs e2e/
```

The tests use the keys in `.env.local` and skip themselves when keys are missing. Sign-in tests need Clerk development-instance keys. The specs cover the home page, Get set up from scratch (user B), the Marketplace, Write a skill, the AI guide, and one user publishing a harness that the other copies. Global setup signs test users A and B in once and saves the browser state to `playwright/.clerk/` (git-ignored), and later runs reuse it while the session lasts, because Clerk rate-limits sign-ins. The RLS test writes rows to the real Supabase project and deletes them afterwards, even when it fails. Set `E2E_BASE_URL` to test an app that is already running instead.

## Quality gates

- **Pre-push hook.** Husky runs `npm run check` before every `git push`. A failing check blocks the push.
- **CI.** `.github/workflows/check.yml` runs on every pull request (including PRs into `prod`) and on pushes to `main`. It uses Node 22, runs `npm ci`, then `npm run check`.
- **Protected `main`.** The `check` job must pass, and the branch must be up to date with `main`, before changes land. Force pushes and deleting `main` are blocked.

`npm run check` runs `eslint`, `next typegen && tsc --noEmit`, `vitest run` and `next build`. Unit tests cover the scan, compose, install tree and install safety steps, the harness schema, tokens and OAuth checks, the Marketplace catalog and search, skills, the AI guide, and setup state.

## Security

- **OAuth first.** Claude Code signs in through the browser, so the setup command has no secret in it. `/api/mcp` checks OAuth tokens with Clerk (the audience must be the MCP URL) and checks `hk_` tokens against their hashes. Anything else is rejected without a lookup.
- **Hashed tokens.** Tokens look like `hk_` plus 32 random characters. Hangar stores only a SHA-256 hash and a short prefix for display (`src/lib/tokens.ts`). The full token is shown once. Revoked tokens stop working. Each user can have at most 10 active tokens.
- **Leak scan before save.** Every upload goes through `src/lib/scan.ts` before it reaches the database. It rejects API keys and tokens (Anthropic, OpenAI, GitHub, AWS, Slack, Stripe/Clerk, Supabase, Google, Hangar), private keys, JWTs, literal Bearer tokens, credentials in URLs, email addresses and home-directory paths. The harness name and description are scanned too. In MCP server configs, values under secret-looking keys, `env` and `headers` values that look like tokens, values after secret-looking CLI flags, and token-like URL segments must be `${VAR}` placeholders. The error tells Claude what to fix and never repeats the secret. Size limits also apply.
- **Abuse limits in Postgres.** Each token gets 120 MCP requests per minute (HTTP 429 with a retry hint after that). Each user gets 60 saves or composes per hour and 20 MB of stored harness parts. Counters live in the `usage_counters` table and are bumped by the `hangar_rate_check` database function, so they hold across serverless instances.
- **RLS on every table.** `harnesses`, `harness_parts`, `api_tokens`, `marketplace_saves`, `harness_installs`, `oauth_connections`, `usage_counters` and `user_flags` have row level security. Each policy limits rows to the Clerk user id in the JWT. Signed-in users can read their own harnesses and delete them, but cannot insert or update them; only the server writes harness rows. Token rows can be created and revoked, but a token's hash and owner can't be changed. Shared harnesses add read-only public policies, and anon can read only their public-safe columns.
- **Safer installs.** Installs check for an empty, unsynced folder, preview every file, back up what they replace and print an undo command. Parts written by someone else (Marketplace copies) get a stronger review before hooks, allow rules or MCP commands are written. Keeping that review through Combine and re-saves is in PR #67 (in review).
- **Sharing.** Sharing re-runs the leak scan on every part. Changing a shared harness's parts, name or description makes it private again, enforced in the database (PR #67, in review).
- **Secret key stays on the server.** `SUPABASE_SECRET_KEY` is read only in `src/lib/server/admin.ts`, which imports `server-only`. Code that uses it filters every query by the user id. The `save_harness` database function can only be called by the service role.
- **`.env` deny rule.** This repo's `.claude/settings.json` denies Claude Code reading or editing `.env` files. The save prompt also tells Claude never to open `.env*` files. Installed harnesses get deny rules only if a source harness had them; Hangar does not add one by default.
- **Keys live in env vars only.** `.env*` files are git-ignored, except `.env.example`, which has names and no secrets.

## Docs

- `docs/PLAN.md`: v1 scope and build order.
- `docs/V2-PLAN.md`: what to fix and add next, based on user tests.
- `docs/FINAL-PLAN.md`: the plan for the final and the worker and verifier handbooks.
- `/report` on the site: what changed for the final, issue by issue, and how it was built.
