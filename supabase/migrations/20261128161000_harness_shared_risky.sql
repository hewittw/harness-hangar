-- #33 follow-up: the hooks and allow rules a public harness had when its owner shared it (or last re-checked it).
-- Saves keep a shared harness public, so the harness page compares against this list and tells the owner when a
-- new hook or allow rule became visible to everyone. Additive: a nullable column; production (main) never reads it.
-- Private to the owner: signed-in users read only their own rows, and anon has no grant on this column (anon only
-- has column grants on public-safe columns, see marketplace_publish). Only the server (service role) writes it.
alter table public.harnesses add column if not exists shared_risky text[];

-- Like the other sharing columns, writing it is not an edit: keep updated_at unchanged (same function as in
-- marketplace_publish, with shared_risky added; it keeps the last_installed_at and reviewed_at rules).
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_ignored text[] := array['last_installed_at', 'reviewed_at', 'visibility', 'slug', 'published_at', 'publisher_name', 'shared_risky', 'updated_at'];
begin
  if (to_jsonb(new) - v_ignored) = (to_jsonb(old) - v_ignored) and to_jsonb(new) <> to_jsonb(old) then
    return new;
  end if;
  new.updated_at := now();
  return new;
end $$;
