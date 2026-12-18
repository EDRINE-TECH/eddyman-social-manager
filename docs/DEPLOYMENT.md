# Deployment outline

This project targets a zero-cost starting configuration using Cloudflare Workers/Pages and Supabase Free. Free quotas, terms and product limits can change; the application must not enable paid billing automatically.

## Local development

1. Install Node.js 20 or later.
2. Run `npm install`.
3. Copy `.dev.vars.example` to `.dev.vars` and fill it locally. Do not commit it.
4. Run the web app with `npm run dev`.
5. Run the Worker locally with Wrangler after installing it and configuring local secrets.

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

The Cron Trigger is only a scheduler wake-up. The durable queue processor must claim due destination rows idempotently, enforce workspace/account/day limits, and stop immediately when emergency stop is enabled. Automatic publishing must remain disabled until real Meta publishing adapters and end-to-end tests are complete.

## Deployment safety

- Do not activate paid plans or billing automatically.
- Monitor database, storage, egress, Worker requests and CPU.
- Pause uploads or publishing when required free quotas are exhausted.
- Never delete media or publishing history automatically.
- Test backup and restoration before onboarding real businesses.
