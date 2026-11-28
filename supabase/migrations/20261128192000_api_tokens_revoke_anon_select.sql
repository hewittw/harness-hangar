-- #67 review: anon no longer needs (or gets) SELECT on public.api_tokens.
-- Checked on main and prod: every read of api_tokens uses either the service role (authenticateToken, touchToken,
-- the landing CTA on main, getSetupState's default) or the signed-in user's Clerk session through userDb()
-- (the /connect list, createToken's count, getSetupState on pages), which runs as `authenticated`. Nothing reads it as
-- anon, and RLS already gave anon zero rows ("own tokens read" is for authenticated only). Defense in depth.
revoke select on public.api_tokens from anon;
