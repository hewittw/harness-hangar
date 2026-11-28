-- When a harness was last fetched for install over MCP (get_harness, install view).
-- Drives the "Get set up" guide on /welcome: step 3 is done once any of the user's harnesses has it set.
-- Additive and backward compatible: a nullable column with no default, so existing code and rows are unaffected.
--
-- Access stays as in restrict_direct_writes: signed-in users can read it on their own rows through the existing
-- table-level SELECT grant and the "own harnesses read" policy; only the server (service role) writes it.
alter table public.harnesses add column if not exists last_installed_at timestamptz;

-- Recording an install is not an edit: keep updated_at (the library's "updated" time and sort order) unchanged
-- when an update changes last_installed_at and nothing else. Every other update still touches updated_at,
-- including save_harness replacing a harness with identical metadata (its parts changed).
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.last_installed_at is distinct from old.last_installed_at
     and (to_jsonb(new) - 'last_installed_at' - 'updated_at') = (to_jsonb(old) - 'last_installed_at' - 'updated_at') then
    return new;
  end if;
  new.updated_at := now();
  return new;
end $$;
