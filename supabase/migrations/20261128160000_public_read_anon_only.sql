-- #33 follow-up (review of PR #52): the public-read policies apply to anon only.
-- With them on `authenticated` too, any signed-in user could read a public row's owner columns (user_id,
-- composed_from, last_installed_at, reviewed_at) through the Data API, because authenticated keeps table-level
-- SELECT (its own-row reads filter on user_id). Anon only has column grants on public-safe columns.
-- The app reads every public row through a client with no user token (the anon role, src/lib/server/community.ts),
-- and every signed-in (RLS) query filters by the user's own id, so nothing in the app changes.
alter policy "public harnesses read" on public.harnesses to anon;
alter policy "public parts read" on public.harness_parts to anon;
