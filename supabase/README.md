# VideoVault backend setup (Supabase)

This folder is the secure-backend foundation for multi-user access to one shared Google Drive.

## Intended behavior

- Users sign in to VideoVault with their own email using Supabase Auth.
- A new account is created with status `pending`; it cannot access the video library.
- The owner approves or blocks accounts.
- Approved users share the same VideoVault library and the single owner-connected Google Drive.
- Google Drive refresh credentials stay server-side in `vv_drive_connection`; never place them in GitHub Pages, browser storage, or client JavaScript.

## Step 1 — Create a Supabase project

1. Create a project at https://supabase.com/dashboard.
2. In Authentication → Providers, enable Email (magic link / OTP).
3. Configure the allowed site URL as `https://minkpack.github.io/videovault/`.
4. Add that URL to the redirect URL allow-list.
5. In Project Settings → API, copy the Project URL and publishable/anon key. These are public client configuration values, not service-role secrets.

## Step 2 — Create the owner account

1. Open VideoVault's future sign-in page and sign in once with the owner's email.
2. In Supabase SQL Editor, run the following, replacing the placeholder with the owner's email:

```sql
update public.vv_users
set role = 'admin', status = 'approved', approved_at = now()
where lower(email) = lower('OWNER_EMAIL_HERE');
```

The owner account must exist first so the auth trigger has created its `vv_users` row. Do not put the owner's email or credentials in this public repository.

## Step 3 — Google Drive connection (backend work still required)

Create a Google Cloud OAuth client for a Web application and enable Google Drive API. The OAuth flow must be completed by the owner with offline access; the callback must exchange the authorization code server-side and store the refresh token encrypted in `vv_drive_connection`.

Required secrets belong in Supabase Edge Function secrets only (never GitHub):
- Google OAuth client ID
- Google OAuth client secret
- Google OAuth redirect URI
- A strong encryption key for the stored Drive refresh token

The OAuth callback and Drive proxy Edge Functions, encryption/decryption, refresh handling, and client integration are **not deployed yet**. Do not insert a real refresh token manually or expose a service-role key in the web app.

## Step 4 — Deploy only after the backend functions exist

The current GitHub Pages app still uses the old browser-side Google OAuth flow. The SQL migration is only the access-control foundation; it does not yet enforce approvals in the live app or provide shared Drive access. Keep the current app behavior until the Edge Functions and sign-in/approval UI have been implemented and tested.

## Apply the schema

Run `supabase/migrations/0001_access_control.sql` in Supabase SQL Editor. The migration creates:
- `vv_users`: pending/approved/blocked users and admin role
- `vv_drive_connection`: server-only shared Drive credentials
- RLS policies so users can read only their own access row, while admins can review and update users

No user-facing client policy is provided for Drive credentials.
## Approved-user access helpers

After applying `0001_access_control.sql`, also run `supabase/migrations/0002_approved_user_helpers.sql` in Supabase SQL Editor. It adds `vv_is_approved()` and `vv_can_access_library()` so future shared-library tables can use a consistent approval gate in their Row Level Security policies. These helper functions do not by themselves connect the current GitHub Pages UI to Supabase; the sign-in, approval-management UI, library tables, and Drive proxy still need implementation and testing.
