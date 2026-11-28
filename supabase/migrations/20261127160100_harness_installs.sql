-- One row each time a harness is fetched for install over MCP (get_harness, install view).
-- harness_version is the harness's updated_at at that moment, so the website can say
-- "Updated since you installed it" when the harness has changed since the latest install.
-- New table, so v1 code on production is unaffected.
create table if not exists public.harness_installs (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  harness_id uuid not null references public.harnesses (id) on delete cascade,
  installed_at timestamptz not null default now(),
  harness_version timestamptz not null
);
create index if not exists harness_installs_user_harness_idx on public.harness_installs (user_id, harness_id, installed_at desc);
create index if not exists harness_installs_harness_id_idx on public.harness_installs (harness_id);

alter table public.harness_installs enable row level security;

-- Signed-in users can read their own installs. Only the server (service role) writes them.
create policy "own installs read" on public.harness_installs for select to authenticated
  using (user_id = (select auth.jwt() ->> 'sub'));

revoke all on public.harness_installs from anon;
revoke insert, update, delete, truncate on public.harness_installs from authenticated;
