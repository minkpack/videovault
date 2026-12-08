# VideoVault

Personal Progressive Web App (PWA) for organizing video files stored in Google Drive.

## Current starter features
- Google OAuth client-side connection using the `drive.file` scope
- Upload MP4 and MPEG-TS (`.ts`) files to Drive
- Camera labels (front/rear/unknown)
- Manual source date/time field and filename date parsing fallback
- Search by source date and hour
- Single or dual video panes
- Edit app metadata stored in Drive `appProperties`
- PWA manifest, service worker, and installable icon

## Publish with GitHub Pages
1. In the repository, open **Settings → Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**.
3. Select branch **main**, folder **/ (root)**, then Save.
4. Wait for the Pages deployment to finish. The expected site URL is https://minkpack.github.io/videovault/.

## Google Drive setup
1. Create a Google Cloud project and enable Google Drive API.
2. Configure OAuth consent screen.
3. Create an OAuth 2.0 Client ID for a Web application.
4. Add the published Pages URL as an Authorized JavaScript origin.
5. Paste the Client ID into the app. Never put a client secret in this static site.

## Important limitations — not production-ready yet
- The static app is a starter/prototype. Review and test before storing important footage.
- Browser playback of MPEG-TS is not guaranteed. The original TS file can be stored/downloaded; playback may require a compatible player or conversion.
- Source timestamp parsing is best-effort. Container metadata extraction is not yet implemented; use the manual source date/time field when filename parsing is unavailable or incorrect.
- Automatic front/rear pairing is not yet implemented as a robust matching workflow.
- Editing metadata changes Drive app properties, not the video bitstream itself.
- Automatic deletion after 60 days is intentionally NOT enabled. GitHub Pages cannot run scheduled background jobs. A secure scheduled backend with explicit safeguards and a recovery/trash period is required before enabling deletion.
- Resumable upload, replacing damaged source files, and reliable dual-stream synchronization still need implementation and testing.
- Do not expose private footage or credentials in this public repository. Only app source code belongs here.

## Privacy
This app requests the Google Drive `drive.file` scope, which limits access to files created by or explicitly opened with the app. Review Google's consent screen before connecting.

## Supabase sign-in and approval UI

The app now includes a Supabase Auth panel with Google-only OAuth, a member status gate, and an admin member list with approve/block actions.

1. In Supabase → Project Settings → API, copy the **Publishable key** (or legacy anon key). Never use the service-role key here.
2. Open the VideoVault site, paste that public key into the Supabase field, and choose **Save connection**.
3. Use Google sign-in only. Enable Google in Supabase Authentication → Providers, and add the GitHub Pages URL to the Auth redirect URL allow-list. GitHub OAuth and email OTP are not offered by the app UI.
4. The owner account should show as Admin. The Admin panel can approve or block other accounts.

The browser stores only the public Supabase key and the normal Supabase Auth session. Database RLS remains the authority for member reads and admin updates. The page-level lock is only a user-interface gate: the existing direct-to-Google-Drive browser flow is still not a secure shared-Drive backend. Do not treat this release as production-ready for private shared footage. Owner-only Drive OAuth callback, encrypted refresh-token storage, and authenticated Drive proxy Edge Functions are still required before all approved members can securely use the owner's single Drive.
