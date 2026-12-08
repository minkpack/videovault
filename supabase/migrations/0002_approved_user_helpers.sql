-- VideoVault approved-user access helpers.
-- Apply after 0001_access_control.sql.
-- Use vv_is_approved() in RLS policies for every user-facing library table.

create or replace function public.vv_is_approved()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.vv_users u
    where u.user_id = (select auth.uid())
      and u.status = 'approved'
  );
$$;

create or replace function public.vv_can_access_library()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.vv_is_approved();
$$;

revoke all on function public.vv_is_approved() from public, anon;
revoke all on function public.vv_can_access_library() from public, anon;
grant execute on function public.vv_is_approved() to authenticated;
grant execute on function public.vv_can_access_library() to authenticated;

comment on function public.vv_is_approved() is
  'True only for an authenticated VideoVault user whose access status is approved.';
comment on function public.vv_can_access_library() is
  'Shared-library RLS gate. Use in policies for all shared video metadata tables.';
