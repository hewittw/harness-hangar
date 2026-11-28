-- #38 LOW 3: a global daily cap on the AI guide, on top of the 30-per-user cap (guide_rate_limit).
--
-- Additive and backward compatible (production on `main` shares this database):
--   * the kind check gains 'guide_all'; existing kinds are unchanged.
--   * hangar_rate_check gains a 'guide_all' branch: 300 guide requests per UTC day across all users. The app calls it
--     with the fixed subject 'all', after the per-user check passes. 'mcp_request', 'save' and 'guide' keep exactly
--     the same limits and windows (main only uses 'mcp_request' and 'save').
--   * day-long windows ('guide' and 'guide_all') are kept for 2 days by the opportunistic cleanup, as before for 'guide'.

alter table public.usage_counters drop constraint usage_counters_kind_check;
alter table public.usage_counters
  add constraint usage_counters_kind_check check (kind in ('mcp_request', 'save', 'guide', 'guide_all'));

create or replace function public.hangar_rate_check(p_subject text, p_kind text) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit int;
  v_window interval;
  v_start timestamptz;
  v_count int;
begin
  case p_kind
    when 'mcp_request' then v_limit := 120; v_window := interval '1 minute';
    when 'save' then v_limit := 60; v_window := interval '1 hour';
    when 'guide' then v_limit := 30; v_window := interval '1 day';
    when 'guide_all' then v_limit := 300; v_window := interval '1 day';
    else raise exception 'unknown rate limit kind: %', p_kind using errcode = '22023';
  end case;
  if p_subject is null or p_subject = '' then
    raise exception 'rate limit subject is required' using errcode = '22023';
  end if;

  -- Fixed windows aligned to the Unix epoch, so the app can compute when one resets.
  v_start := date_bin(v_window, now(), timestamptz '1970-01-01 00:00:00+00');

  insert into public.usage_counters as u (subject, kind, window_start, count)
  values (p_subject, p_kind, v_start, 1)
  on conflict (subject, kind, window_start) do update set count = u.count + 1
  returning u.count into v_count;

  -- Opportunistic cleanup (about 1 call in 100): drop windows that ended a while ago,
  -- so the table stays small without a cron job. Day-long guide windows are kept for 2 days.
  if random() < 0.01 then
    delete from public.usage_counters
    where (kind not in ('guide', 'guide_all') and window_start < now() - interval '2 hours')
       or (kind in ('guide', 'guide_all') and window_start < now() - interval '2 days');
  end if;

  return v_count <= v_limit;
end
$$;

revoke execute on function public.hangar_rate_check(text, text) from public, anon, authenticated;
grant execute on function public.hangar_rate_check(text, text) to service_role;
