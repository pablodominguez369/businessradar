-- handle_new_user() is only meant to run as the auth.users trigger.
-- Supabase's security advisor flagged it as callable through /rest/v1/rpc; revoke direct execution.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
