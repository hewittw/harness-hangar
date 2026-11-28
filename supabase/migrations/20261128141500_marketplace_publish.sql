-- #33 Publish and share harnesses in the Marketplace.
-- Additive and backward compatible: new nullable columns (visibility defaults to 'private', so every existing
-- harness stays private), a wider source check, and read-only policies. Production (main) never reads these
-- columns and never queries harnesses as anon, so it is unaffected.

alter table public.harnesses
  add column if not exists visibility text not null default 'private',
  add column if not exists slug text,
  add column if not exists published_at timestamptz,
  add column if not exists publisher_name text;

alter table public.harnesses
  add constraint harnesses_visibility_check check (visibility in ('private', 'public')),
  add constraint harnesses_slug_key unique (slug),
  add constraint harnesses_slug_check check (slug is null or (char_length(slug) between 3 and 80 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')),
  add constraint harnesses_publisher_name_check check (publisher_name is null or char_length(publisher_name) between 1 and 40),
  -- A public harness always has its share link, date and display name.
  add constraint harnesses_public_complete check (
    visibility = 'private' or (slug is not null and published_at is not null and publisher_name is not null)
  );

-- Copies made with "Copy to my harnesses" are saved with source 'marketplace'.
alter table public.harnesses drop constraint harnesses_source_check;
alter table public.harnesses add constraint harnesses_source_check check (source in ('upload', 'compose', 'marketplace'));

create index if not exists harnesses_public_published_idx on public.harnesses (published_at desc) where visibility = 'public';

-- Read-only public access. Anyone (signed out or signed in) may read public harnesses and their parts.
-- All writes stay as before: only the server (service role) writes harness rows, always filtered by the owner's id,
-- and signed-in users may only delete their own harnesses ("own harnesses delete").
create policy "public harnesses read" on public.harnesses for select to anon, authenticated
  using (visibility = 'public');

create policy "public parts read" on public.harness_parts for select to anon, authenticated
  using (exists (select 1 from public.harnesses h where h.id = harness_id and h.visibility = 'public'));

-- Signed-out visitors get only the columns a public page needs: never the owner's id, the harnesses it was
-- combined from, or when it was installed/reviewed. Columns added later stay hidden from anon by default.
revoke all on public.harnesses from anon;
grant select (id, name, description, source, created_at, updated_at, visibility, slug, published_at, publisher_name)
  on public.harnesses to anon;
revoke all on public.harness_parts from anon;
grant select (id, harness_id, kind, name, content, position, created_at) on public.harness_parts to anon;

-- Defense in depth: signed-in users never need these table privileges (no policy uses them).
revoke truncate, references, trigger on public.harnesses from authenticated;
revoke truncate, references, trigger on public.harness_parts from authenticated;

-- Publishing or unpublishing is not an edit: keep updated_at (the library's "Updated" time and sort order, and the
-- "Updated since you installed it" notice) unchanged when only sharing columns change. Same rule as before for
-- last_installed_at and reviewed_at (see harness_last_installed_at and harness_reviewed_at); this version keeps both.
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_ignored text[] := array['last_installed_at', 'reviewed_at', 'visibility', 'slug', 'published_at', 'publisher_name', 'updated_at'];
begin
  if (to_jsonb(new) - v_ignored) = (to_jsonb(old) - v_ignored) and to_jsonb(new) <> to_jsonb(old) then
    return new;
  end if;
  new.updated_at := now();
  return new;
end $$;
