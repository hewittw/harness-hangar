-- #38 LOW 6: defense in depth on public.api_tokens. Revoke table privileges no code path uses.
--
-- Checked on both branches (main and prod):
--   * anon never touches api_tokens. Token lookups (authenticateToken) and last_used_at (touchToken) use the
--     service role.
--   * authenticated (the user's Clerk session, userDb()) reads its own rows, INSERTs new tokens (createToken, with the
--     "own tokens insert" policy and the api_tokens_cap trigger) and UPDATEs revoked_at (revokeToken, column grant
--     on revoked_at and label). These are kept.
--   * Nothing ever DELETEs or TRUNCATEs api_tokens (revoking a token sets revoked_at), and nothing needs REFERENCES or
--     TRIGGER.
-- So: revoke every write from anon, and DELETE, TRUNCATE, REFERENCES and TRIGGER from authenticated.
-- Additive in effect: no current query loses a privilege it uses. The unused "own tokens delete" policy stays (with
-- no DELETE grant it does nothing), so this can be undone with a single grant.

revoke insert, update, delete, truncate, references, trigger on public.api_tokens from anon;
revoke delete, truncate, references, trigger on public.api_tokens from authenticated;
