-- Defense in depth for marketplace_saves (additive): keep only the table privileges the RLS policies use.
-- Signed-in users read, add (insert ... on conflict do nothing) and remove their own hearts; nothing else.
-- Signed-out visitors keep hearts in their browser and never touch this table.
revoke all on public.marketplace_saves from anon;
revoke update, truncate, references, trigger on public.marketplace_saves from authenticated;
