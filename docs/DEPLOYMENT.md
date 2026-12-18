# Deployment outline

This project targets a zero-cost starting configuration using Cloudflare Workers/Pages and Supabase Free. Free quotas, terms and product limits can change; the application must not enable paid billing automatically.

## Local development

1. Install Node.js 20 or later.
2. Run `npm install`.
3. Copy `.dev.vars.example` to `.dev.vars` and fill it locally. Do not commit it.
4. Run the web app with `npm run dev`.
5. Run the Worker locally with Wrangler after installing it and configuring local secrets.

## Vercel frontend deployment

The repository includes `vercel.json` for Vite builds and SPA route fallback.

1. Import `EDRINE-TECH/eddyman-social-manager` into Vercel.
2. Keep the Root Directory as `./`.
3. Use the Vite framework preset.
4. Build command: `npm run build`.
5. Output directory: `dist`.
6. Add these three frontend environment variables in **Vercel → Project → Settings → Environment Variables** for Production (and Preview only if you intend to test previews):

   - `VITE_SUPABASE_URL`: your Supabase project URL.
   - `VITE_SUPABASE_ANON_KEY`: your Supabase publishable/anon key only.
   - `VITE_API_BASE_URL`: the HTTPS base URL of the deployed Cloudflare Worker, without a trailing slash.

7. Redeploy after adding or changing these variables; Vite embeds them at build time.

**Why these three are not entered in the app's normal Settings page:** the frontend needs the Supabase URL/key before it can initialize Supabase authentication, and it needs the Worker URL before it can call the backend. These are public-client bootstrap configuration, not private integration secrets. They cannot be securely/consistently changed by a logged-in Settings form that itself depends on those values. The Supabase anon/publishable key is designed to be public and must be protected by correct RLS policies. Never put the Supabase service-role key, `APP_ENCRYPTION_KEY`, or Meta App Secret in Vercel `VITE_` variables.

Meta App ID/Secret, AI provider keys and email provider keys remain configured in the app's Settings page and encrypted by the Worker.

## Required deployment order

1. Create/configure Supabase and apply all SQL migrations.
2. Deploy the Cloudflare Worker and set its secrets/variables.
3. Deploy the Vercel frontend with the three variables above.
4. Set the Worker `APP_PUBLIC_URL` and `APP_ALLOWED_ORIGINS` to the exact Vercel deployment origin, then redeploy/restart the Worker if required.
5. Test sign-in, workspace creation, media upload, Meta OAuth and manual publishing before enabling the scheduler.

## Supabase

1. Create a Supabase project.
2. Apply SQL migrations in `supabase/migrations` in numeric order.
3. Enable email/password authentication and configure allowed redirect URLs.
4. Confirm RLS is enabled and test with two different workspace users.
5. Create a private Storage bucket for media and apply workspace-scoped object policies before enabling uploads.

## Cloudflare Worker

Set encrypted Worker secrets:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `APP_ENCRYPTION_KEY` (32 random bytes, base64 or 64-character hex)

Set `APP_PUBLIC_URL` as a Cloudflare Worker variable to the public frontend origin (for example, your Cloudflare Pages URL). Meta OAuth returns users to this URL after authorization.

Set `APP_ALLOWED_ORIGINS` to the exact deployed frontend origin(s). Do not use a wildcard for credentialed requests.

## Meta OAuth setup

1. Deploy the Worker and note its HTTPS domain.
2. In the Meta credentials form, set the redirect URI to the exact Worker callback URL: `https://YOUR-WORKER-DOMAIN/api/meta/callback`.
3. Add that exact URI to the Meta app's Valid OAuth Redirect URIs.
4. Add the Facebook Login use case and request only the required permissions: `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `instagram_basic`, and `instagram_content_publish`.
5. Ensure Instagram professional accounts are linked to eligible Facebook Pages for this Facebook Login flow.
6. Complete Meta app review and business verification where Meta requires them before connecting accounts outside app-role/tester access.

OAuth state is short-lived and single-use. Page and Instagram access tokens are stored encrypted server-side; they are never returned to the browser.

## Scheduler and publishing

The Worker includes a five-minute Cron Trigger and a server-side queue processor. It claims due destinations through the database locking function, enforces workspace/account/day limits, retries temporary failures up to three times, records individual attempts, and respects the emergency stop.

**The scheduler is deliberately disabled by default.** Leave the Worker variable `SCHEDULER_ENABLED` unset or set to `false` until a real deployment has completed live Meta tests. Only then set it to `true` in Cloudflare Worker variables. Scheduled posts will remain saved while the flag is off. The dashboard emergency stop is stored in Supabase and is checked by the queue claim function.

The current publishing adapters support:
- Facebook Pages: text Feed posts, single-image Feed posts, image carousels, video Feed posts, and Reels.
- Instagram professional accounts: single-image Feed posts, image carousels, Feed videos, Reels, and image/video Stories.

Facebook Page Reels are implemented. Facebook Page Stories are not enabled in this release. Live publishing has not been tested against a connected production Meta app; Meta permissions, app review, media processing, and account eligibility must be verified before relying on it. Manual publishing is available once deployed and configured.

## Deployment safety

- Do not activate paid plans or billing automatically.
- Monitor database, storage, egress, Worker requests and CPU.
- Pause uploads or publishing when required free quotas are exhausted.
- Never delete media or publishing history automatically.
- Test backup and restoration before onboarding real businesses.
