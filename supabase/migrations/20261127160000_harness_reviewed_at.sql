-- When the owner last reviewed a harness on the website (/library/<id>/review).
-- Null means "saved by Claude through the MCP save_harness tool and not reviewed yet": My harnesses and the
-- harness page then show a "New: review what was saved" badge.
--
-- Additive and backward compatible:
-- - The default is now(), so every row that exists when this runs counts as reviewed (no wall of badges for
--   harnesses saved before this shipped), and so does every row created any other way: website Combine,
--   starter packs, the account's basics, and v1 code on production (it does not know this column).
-- - Only the v2 MCP save_harness tool clears it (sets it to null) right after a save, which turns the badge on.
--   The review page sets it back to now().
-- Reads go through the existing table-level SELECT grant and the "own harnesses read" policy; only the
-- server (service role) writes it, as for every other harnesses column (see restrict_direct_writes).
alter table public.harnesses add column if not exists reviewed_at timestamptz default now();

-- Reviewing is not an edit, just like recording an install: keep updated_at unchanged when an update changes
-- only last_installed_at and/or reviewed_at. Otherwise "Updated since you installed it" would show up right
-- after a review. Every other update still touches updated_at, exactly as before (including save_harness
-- replacing a harness with identical metadata, because its parts changed).
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.last_installed_at is distinct from old.last_installed_at or new.reviewed_at is distinct from old.reviewed_at)
     and (to_jsonb(new) - 'last_installed_at' - 'reviewed_at' - 'updated_at')
       = (to_jsonb(old) - 'last_installed_at' - 'reviewed_at' - 'updated_at') then
    return new;
  end if;
  new.updated_at := now();
  return new;
end $$;
