-- Lock down which roles can call functions directly through the API (Supabase Security Advisor).
--
-- Postgres lets everyone (PUBLIC) execute a new function, and revoking from anon alone doesn't undo
-- that, so some functions were still callable without signing in.
--
-- 1. Trigger functions: only ever run as triggers, which don't check EXECUTE when they fire, so
--    nobody needs to call them.
-- 2. RLS helpers: the policies run them as the signed-in user, so authenticated must keep EXECUTE.
--    Signed-out users have no policies and no reason to call them.
-- 3. join_group_by_code: signed-in users only.
--
-- The remaining "signed-in users can execute" warnings are the app's own actions (buy_item,
-- feed_pet, visit_mate, ...). Each one checks auth.uid() itself, so those are intended.
--
-- Run in the Supabase SQL editor after 029. Safe for older builds: nothing the app calls changes.

-- 1. Trigger functions
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.handle_new_group() from public, anon, authenticated;
revoke execute on function public.fill_message_report() from public, anon, authenticated;
revoke execute on function public.fill_message_reaction() from public, anon, authenticated;

-- 2. RLS helpers
revoke execute on function public.is_group_member(uuid) from public, anon;
revoke execute on function public.shares_group_with(uuid) from public, anon;
grant execute on function public.is_group_member(uuid) to authenticated;
grant execute on function public.shares_group_with(uuid) to authenticated;

-- 3. Joining a group
revoke execute on function public.join_group_by_code(text) from public, anon;
grant execute on function public.join_group_by_code(text) to authenticated;
