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
2. Apply SQL migrations in `supabase/migrations`.
3. Enable email/password authentication and configure allowed redirect URLs.
4. Confirm RLS is enabled and test with two different workspace users.
5. Create a private Storage bucket for media and apply workspace-scoped object policies before enabling uploads.

## Cloudflare Worker

Set encrypted Worker secrets:
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `APP_ENCRYPTION_KEY

Set `APP_PUBLIC_URL` as a Cloudflare Worker variable to the public frontend origin (for example, your Cloudflare Pages URL). Meta OAuth returns users to this URL after authorization. In the Meta credentials form, set the redirect URI to the exact Worker callback URL: `https://YOUR-WORKER-DOMAIN/api/meta/callback`. Add that exact URI to the Meta app's Valid OAuth Redirect URIs. Do not use the frontend URL as the OAuth callback.
`

Set `APP_ALLOWED_ORIGINS` to the exact deployed frontend origin(s). Do not use a wildcard for credentialed requests.

The five-minute Cron Trigger is a scheduler wake-up only. The durable queue processor must claim due destination rows idempotently, enforce workspace/account/day limits, and stop immediately when emergency stop is enabled.

## Meta

Configure the OAuth redirect URL to match the deployed Worker endpoint. Use the minimum required Meta permissions. Publishing is only enabled after Meta app setup, review/approval where required, account eligibility and real end-to-end tests.

## Deployment safety

- Do not activate paid plans or billing automatically.
- Monitor database, storage, egress, Worker requests and CPU.
- Pause uploads or publishing when required free quotas are exhausted.
- Never delete media or publishing history automatically.
- Test backup and restoration before onboarding real businesses.
