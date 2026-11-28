-- One row per (user, OAuth client) that has called the MCP server with a Clerk OAuth access token.
-- It is the OAuth twin of api_tokens.last_used_at: it drives steps 1 and 2 of the "Get set up"
-- guide on /welcome for people who connected Claude Code by signing in instead of with a token.
-- New table, so v1 code on production is unaffected.
create table if not exists public.oauth_connections (
  user_id text not null,
  client_id text not null default '',
  first_used_at timestamptz not null default now(),
  last_used_at timestamptz not null default now(),
  primary key (user_id, client_id)
);

alter table public.oauth_connections enable row level security;

-- Signed-in users can read their own rows. Only the server (service role) writes them.
create policy "own oauth connections read" on public.oauth_connections for select to authenticated
  using (user_id = (select auth.jwt() ->> 'sub'));

revoke all on public.oauth_connections from anon;
revoke insert, update, delete, truncate on public.oauth_connections from authenticated;
