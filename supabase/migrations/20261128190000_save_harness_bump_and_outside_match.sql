-- #67 review follow-ups to outside_parts_and_unpublish (#56, #57). Additive: save_harness keeps its exact signature,
-- return value and behavior for main's calls; touch_updated_at is not redefined.
--
-- 1. updated_at on a content change. When a replace changed the parts of a PUBLIC harness, the only row column that
--    changed was visibility, which touch_updated_at ignores, so updated_at stayed put. That hid the change from
--    "Updated since you installed it" and from the review page's stale-page check (which could then clear
--    has_outside_parts for parts the owner never saw). Now, whenever the parts change, a separate UPDATE after the
--    parts are rewritten sets updated_at = now(). (A separate statement: setting it inside the main UPDATE would be
--    undone by touch_updated_at's and harnesses_touch_keep's rules.)
-- 2. Copied parts under a new name. save_harness under a NEW name with parts copied from a flagged harness used to
--    produce an unflagged harness. Now the flag is also set when any incoming part matches (same kind, name and
--    content) a part of another of the user's harnesses that has has_outside_parts.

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
  -- a harness it was built from has them, or one of its parts is a part of another flagged harness of this user.
  v_outside := (case when v_id is null then p_source = 'marketplace' else coalesce(v_old_outside, false) end)
    or exists (
      select 1 from public.harnesses s
      where s.user_id = p_user_id and s.id = any(coalesce(p_composed_from, '{}')) and s.has_outside_parts
    )
    or exists (
      select 1
      from jsonb_array_elements(p_parts) as e
      join public.harness_parts hp
        on hp.user_id = p_user_id and hp.kind = e ->> 'kind' and hp.name = e ->> 'name' and hp.content = e -> 'content'
      join public.harnesses s
        on s.id = hp.harness_id and s.user_id = p_user_id and s.has_outside_parts
      where v_id is null or s.id <> v_id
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

  -- The parts changed: that is an edit, whatever else did or didn't change on the row.
  if v_parts_changed then
    update public.harnesses set updated_at = now() where id = v_id;
  end if;

  return v_id;
end
$$;

revoke execute on function public.save_harness(text, text, text, text, uuid[], jsonb, boolean) from public, anon, authenticated;
grant execute on function public.save_harness(text, text, text, text, uuid[], jsonb, boolean) to service_role;
