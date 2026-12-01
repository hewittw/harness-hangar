-- Revoking a token is final. Users may set revoked_at on their own tokens (the "own tokens revoke" policy and the
-- column grant), but nothing may clear it afterwards (revoking twice just moves the timestamp, which is harmless). Without this a user could PATCH revoked_at back
-- to null through the Data API and bring a revoked token back, getting around the token cap.
-- Additive: a new trigger function and trigger; no existing object changes.

create or replace function public.api_tokens_keep_revoked()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.revoked_at is not null and new.revoked_at is null then
    raise exception 'A revoked token stays revoked.' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.api_tokens_keep_revoked() from public, anon, authenticated;

drop trigger if exists api_tokens_keep_revoked on public.api_tokens;
create trigger api_tokens_keep_revoked
  before update of revoked_at on public.api_tokens
  for each row execute function public.api_tokens_keep_revoked();
