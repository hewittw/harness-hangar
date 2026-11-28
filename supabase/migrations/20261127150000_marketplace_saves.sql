-- Marketplace hearts: which Marketplace items a signed-in user saved. Additive; nothing else changes.
-- user_id is the Clerk user id (JWT "sub"), the same pattern as the init migration.
-- Users read, add and remove their own rows directly through RLS (no service role needed).

create table public.marketplace_saves (
  user_id text not null default (auth.jwt() ->> 'sub'),
  item_slug text not null check (char_length(item_slug) between 1 and 100 and item_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  created_at timestamptz not null default now(),
  primary key (user_id, item_slug)
);

alter table public.marketplace_saves enable row level security;

create policy "own saves read" on public.marketplace_saves for select to authenticated
  using (user_id = (select auth.jwt() ->> 'sub'));
create policy "own saves insert" on public.marketplace_saves for insert to authenticated
  with check (user_id = (select auth.jwt() ->> 'sub'));
create policy "own saves delete" on public.marketplace_saves for delete to authenticated
  using (user_id = (select auth.jwt() ->> 'sub'));

-- Inserts go straight through RLS, so cap the rows per user in the database too (the catalog has a few hundred items).
-- The advisory lock serializes concurrent inserts for one user so they can't race past the count.
create function public.enforce_marketplace_saves_cap() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('marketplace_saves:' || new.user_id));
  if (select count(*) from public.marketplace_saves where user_id = new.user_id) >= 1000 then
    raise exception 'SAVES_LIMIT' using errcode = 'P0001';
  end if;
  return new;
end
$$;

revoke execute on function public.enforce_marketplace_saves_cap() from public, anon, authenticated;

create trigger marketplace_saves_cap before insert on public.marketplace_saves
  for each row execute function public.enforce_marketplace_saves_cap();
