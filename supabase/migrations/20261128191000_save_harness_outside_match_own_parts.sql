-- #67 review, follow-up to save_harness_bump_and_outside_match: the "incoming part matches a part of a flagged
-- harness" rule also caught the user's OWN parts once they had been combined with a Marketplace copy (their rule now
-- also lives in the flagged combined harness). A part the user also has in one of their unflagged harnesses is their
-- own, so it no longer sets the flag. Same signature, return value and behavior for main's calls.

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
      where (v_id is null or s.id <> v_id)
        -- A part the user also has in one of their unflagged harnesses is their own (for example their own rule
        -- that was combined with a Marketplace copy), so it doesn't count.
        and not exists (
          select 1
          from public.harness_parts op
          join public.harnesses o on o.id = op.harness_id and o.user_id = p_user_id and not o.has_outside_parts
          where op.user_id = p_user_id and op.kind = hp.kind and op.name = hp.name and op.content = hp.content
            and (v_id is null or o.id <> v_id)
        )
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
