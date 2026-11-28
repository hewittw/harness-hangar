-- #56 and #57 (security review #38).
--
-- #56: "this harness contains parts someone else wrote" must survive Combine, the guide's Create it, and re-saves.
--   harnesses.has_outside_parts is set by save_harness whenever
--     * a new harness is saved as a Marketplace copy (p_source = 'marketplace'), or
--     * it is replacing a harness that already has the flag (re-saving never clears it), or
--     * any harness it was built from (p_composed_from, the user's own harnesses only) has the flag.
--   Only the owner clears it, by reviewing and saving the harness on the website's review page (/library/<id>/review).
--   get_harness gives the one-item-at-a-time stranger review whenever it is set.
--
-- #57: changing a shared (public) harness makes it private again, so new content never goes public without a new
--   share review. save_harness does it when the parts change, and a trigger does it when the name or description
--   changes (update_harness, the website's edit form, or save_harness with a new description). Every write to
--   harness_parts goes through save_harness (anon and authenticated have no write grants on harness_parts), so no
--   save path can skip it. The slug, publisher name and published_at are kept, so sharing again restores the link.
--
-- Additive and backward compatible (production on `main` shares this database):
--   * a new column with a constant default; main never reads it.
--   * save_harness keeps its exact signature, return value and behavior for main's calls (insert, HARNESS_EXISTS,
--     replace). It now also maintains the flag and unpublishes a public harness whose parts changed; main never
--     publishes anything, so for main's harnesses the second part never applies.
--   * touch_updated_at is not redefined. A second BEFORE UPDATE trigger, named so it runs after harnesses_touch,
--     keeps updated_at unchanged when only the new flag (plus columns touch_updated_at already ignores) changed, so
--     setting or clearing the flag is not an "edit" ("Updated since you installed it" stays quiet after a review).

alter table public.harnesses add column if not exists has_outside_parts boolean not null default false;

-- ---------- keep updated_at when only the flag changes ----------
create or replace function public.harnesses_keep_updated_at() returns trigger
language plpgsql set search_path = '' as $$
declare
  -- touch_updated_at's ignored columns, plus has_outside_parts.
  v_ignored text[] := array['last_installed_at', 'reviewed_at', 'visibility', 'slug', 'published_at', 'publisher_name', 'shared_risky', 'has_outside_parts', 'updated_at'];
begin
  if new.has_outside_parts is distinct from old.has_outside_parts and (to_jsonb(new) - v_ignored) = (to_jsonb(old) - v_ignored) then
    new.updated_at := old.updated_at;
  end if;
  return new;
end $$;

-- Triggers of the same kind fire in name order: "harnesses_touch" runs first, then this one.
drop trigger if exists harnesses_touch_keep on public.harnesses;
create trigger harnesses_touch_keep before update on public.harnesses
  for each row execute function public.harnesses_keep_updated_at();

-- ---------- unpublish when the public name or description changes ----------
create or replace function public.harnesses_unpublish_on_edit() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.visibility = 'public' and new.visibility = 'public'
     and (new.name is distinct from old.name or new.description is distinct from old.description) then
    new.visibility := 'private';
  end if;
  return new;
end $$;

drop trigger if exists harnesses_unpublish_on_edit on public.harnesses;
create trigger harnesses_unpublish_on_edit before update on public.harnesses
  for each row execute function public.harnesses_unpublish_on_edit();

revoke execute on function public.harnesses_keep_updated_at() from public, anon, authenticated;
revoke execute on function public.harnesses_unpublish_on_edit() from public, anon, authenticated;

-- ---------- existing Marketplace copies get the flag (updated_at kept by the trigger above) ----------
update public.harnesses set has_outside_parts = true where source = 'marketplace' and not has_outside_parts;

-- ---------- save_harness: same signature, now keeps the flag and unpublishes on change ----------
create or replace function public.save_harness(
  p_user_id text,
  p_name text,
  p_description text,
  p_source text,
  p_composed_from uuid[],
  p_parts jsonb,
  p_replace boolean
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_old_outside boolean;
  v_outside boolean;
  v_parts_changed boolean;
begin
  select id, has_outside_parts into v_id, v_old_outside
    from public.harnesses where user_id = p_user_id and name = p_name for update;
  if v_id is not null and not p_replace then
    raise exception 'HARNESS_EXISTS' using errcode = 'P0001';
  end if;

  -- Someone else's parts are in it if: it's a new Marketplace copy, the harness it replaces already had them,
  -- or a harness it was built from has them (only the user's own harnesses are looked at).
  v_outside := (case when v_id is null then p_source = 'marketplace' else coalesce(v_old_outside, false) end)
    or exists (
      select 1 from public.harnesses s
      where s.user_id = p_user_id and s.id = any(coalesce(p_composed_from, '{}')) and s.has_outside_parts
    );

  if v_id is null then
    insert into public.harnesses (user_id, name, description, source, composed_from, has_outside_parts)
    values (p_user_id, p_name, p_description, p_source, coalesce(p_composed_from, '{}'), v_outside)
    returning id into v_id;
  else
    select
      coalesce((select jsonb_agg(jsonb_build_array(hp.kind, hp.name, hp.content) order by hp.position)
                from public.harness_parts hp where hp.harness_id = v_id), '[]'::jsonb)
      is distinct from
      coalesce((select jsonb_agg(jsonb_build_array(e ->> 'kind', e ->> 'name', e -> 'content') order by o)
                from jsonb_array_elements(p_parts) with ordinality as t(e, o)), '[]'::jsonb)
      into v_parts_changed;

    update public.harnesses
      set description = p_description,
          source = p_source,
          composed_from = coalesce(p_composed_from, '{}'),
          has_outside_parts = v_outside,
          -- A shared harness whose parts changed is private again until its owner re-shares it (#57).
          -- (A new name or description is handled by the harnesses_unpublish_on_edit trigger.)
          visibility = case when v_parts_changed then 'private' else visibility end
      where id = v_id;
    delete from public.harness_parts where harness_id = v_id;
  end if;

  insert into public.harness_parts (harness_id, user_id, kind, name, content, position)
  select v_id, p_user_id, e ->> 'kind', e ->> 'name', e -> 'content', (o - 1)::int
  from jsonb_array_elements(p_parts) with ordinality as t(e, o);

  return v_id;
end
$$;

revoke execute on function public.save_harness(text, text, text, text, uuid[], jsonb, boolean) from public, anon, authenticated;
grant execute on function public.save_harness(text, text, text, text, uuid[], jsonb, boolean) to service_role;
