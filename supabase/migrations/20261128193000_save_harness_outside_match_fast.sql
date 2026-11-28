-- #67 re-review (performance): the outside-part matching added in save_harness_outside_match_own_parts could take
-- 18-37 s for a user near the caps (25 harnesses x 300 parts): the planner ran the "own part" anti-join before
-- filtering to flagged harnesses. PostgREST's 8 s statement_timeout then turned the save into a failure, for main
-- (v1) too, which calls the same function.
--
-- Rewrite, same signature, return value and results:
--   * skip the matching entirely unless the flag isn't already set and the user has another flagged harness
--     (the common case: no Marketplace copies at all);
--   * drive it from the user's flagged harnesses (at most 25) and the incoming parts, each MATERIALIZED, joined to
--     harness_parts through the (harness_id, kind, name) unique index;
--   * check "the user also has this exact part in an unflagged harness" per match, again through that index.
-- No new index is needed. touch_updated_at is not redefined.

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
  v_parts_changed boolean := false;
begin
  select id, has_outside_parts into v_id, v_old_outside
    from public.harnesses where user_id = p_user_id and name = p_name for update;
  if v_id is not null and not p_replace then
    raise exception 'HARNESS_EXISTS' using errcode = 'P0001';
  end if;

  -- Someone else's parts are in it if: it's a new Marketplace copy, the harness it replaces already had them,
  -- a harness it was built from has them, or one of its parts is a part of another flagged harness of this user
  -- (and not also in one of the user's unflagged harnesses, which makes it their own).
  v_outside := (case when v_id is null then p_source = 'marketplace' else coalesce(v_old_outside, false) end)
    or exists (
      select 1 from public.harnesses s
      where s.user_id = p_user_id and s.id = any(coalesce(p_composed_from, '{}')) and s.has_outside_parts
    );

  if not v_outside and exists (
    select 1 from public.harnesses s
    where s.user_id = p_user_id and s.has_outside_parts and (v_id is null or s.id <> v_id)
  ) then
    v_outside := exists (
      with flagged as materialized (
        select s.id from public.harnesses s
        where s.user_id = p_user_id and s.has_outside_parts and (v_id is null or s.id <> v_id)
      ),
      incoming as materialized (
        select distinct e ->> 'kind' as kind, e ->> 'name' as name, e -> 'content' as content
        from jsonb_array_elements(p_parts) as e
      ),
      m as materialized (
        select i.kind, i.name, i.content
        from incoming i
        join flagged f on true
        join public.harness_parts hp on hp.harness_id = f.id and hp.kind = i.kind and hp.name = i.name
        where hp.content = i.content
      )
      select 1 from m
      where not exists (
        select 1
        from public.harnesses o
        join public.harness_parts op on op.harness_id = o.id and op.kind = m.kind and op.name = m.name
        where o.user_id = p_user_id and not o.has_outside_parts and (v_id is null or o.id <> v_id)
          and op.content = m.content
      )
    );
  end if;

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
          visibility = case when v_parts_changed then 'private' else visibility end
      where id = v_id;
    delete from public.harness_parts where harness_id = v_id;
  end if;

  insert into public.harness_parts (harness_id, user_id, kind, name, content, position)
  select v_id, p_user_id, e ->> 'kind', e ->> 'name', e -> 'content', (o - 1)::int
  from jsonb_array_elements(p_parts) with ordinality as t(e, o);

  -- The parts changed: that is an edit, whatever else did or didn't change on the row.
  if v_parts_changed then
    update public.harnesses set updated_at = now() where id = v_id;
  end if;

  return v_id;
end
$$;

revoke execute on function public.save_harness(text, text, text, text, uuid[], jsonb, boolean) from public, anon, authenticated;
grant execute on function public.save_harness(text, text, text, text, uuid[], jsonb, boolean) to service_role;
