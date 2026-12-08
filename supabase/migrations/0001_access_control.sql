-- VideoVault access control foundation.
-- Apply this migration in the Supabase SQL Editor.
-- Bootstrap the owner account only after signing in once with the owner email.

create extension if not exists pgcrypto;

create table if not exists public.vv_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  role text not null default 'user' check (role in ('admin','user')),
  status text not null default 'pending' check (status in ('pending','approved','blocked')),
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  approved_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);

create unique index if not exists vv_users_email_lower_idx
  on public.vv_users (lower(email));

create table if not exists public.vv_drive_connection (
  id boolean primary key default true check (id = true),
  google_email text not null,
  access_token_encrypted text,
  refresh_token_encrypted text not null,
  token_expiry timestamptz,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.vv_users enable row level security;
alter table public.vv_drive_connection enable row level security;

create or replace function public.vv_is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.vv_users u
    where u.user_id = (select auth.uid())
      and u.role = 'admin'
      and u.status = 'approved'
  );
$$;

create or replace function public.vv_create_pending_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.vv_users(user_id, email, role, status)
  values (new.id, coalesce(new.email, ''), 'user', 'pending')
  on conflict (user_id) do update set email = excluded.email, updated_at = now();
  return new;
end;
$$;

drop trigger if exists vv_auth_user_created on auth.users;
create trigger vv_auth_user_created
after insert on auth.users
for each row execute procedure public.vv_create_pending_user();

drop policy if exists "users read own access row" on public.vv_users;
create policy "users read own access row"
on public.vv_users for select to authenticated
using (user_id = (select auth.uid()) or public.vv_is_admin());

drop policy if exists "admins update access rows" on public.vv_users;
create policy "admins update access rows"
on public.vv_users for update to authenticated
using (public.vv_is_admin())
with check (public.vv_is_admin());

-- No client-side policies are intentionally created for Drive credentials.
-- Only trusted Edge Functions using the Supabase service role may access this table.

revoke all on public.vv_drive_connection from anon, authenticated;
grant select on public.vv_users to authenticated;
grant update (status, role, approved_at, approved_by, updated_at) on public.vv_users to authenticated;
grant execute on function public.vv_is_admin() to authenticated;

-- After the owner has signed in once, run this separately in SQL Editor:
-- update public.vv_users
-- set role='admin', status='approved', approved_at=now()
-- where lower(email)=lower('OWNER_EMAIL_HERE');
