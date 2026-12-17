# Credential and configuration policy

## Never hardcode secrets

The repository must contain no real Meta App Secret, Meta access token, Supabase service-role key, AI API key, email API key, Cloudflare API token, encryption key or password.

## Deployment bootstrap secrets

The Worker needs access to its platform control-plane Supabase project before the dashboard can load. These deployment-level values are provisioned through Cloudflare Worker encrypted secrets (or local `.dev.vars` for development):

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` — server only
- `APP_ENCRYPTION_KEY` — 32 random bytes, base64 or 64-character hex

The service-role key and encryption key must never be included in Vite variables, HTML, browser JavaScript, GitHub commits or embed snippets.

Changing the control-plane Supabase project is an infrastructure migration: export and verify data, provision the new project, apply migrations, update Worker secrets, redeploy and verify. It is not a normal editable text field because the application depends on that database to load its own settings.

## Workspace-level integrations

The authenticated dashboard manages workspace-specific credentials through the Worker API. Values are encrypted with AES-256-GCM before being stored. The browser receives only connection metadata and a configured/not-configured state, never the stored secret.

Workspace integrations include:
- Meta App ID and App Secret, OAuth configuration and account authorisations.
- AI provider keys and model preferences.
- Email provider key and sender configuration.
- Optional tenant-specific Supabase connection details for future isolated deployments.

Cloudflare account tokens are deployment/operator credentials and should remain in Cloudflare/GitHub deployment secrets. The running social manager does not need a Cloudflare API token for routine post publishing.

## Key rotation

Rotating `APP_ENCRYPTION_KEY` requires a controlled re-encryption migration. Do not replace it casually: existing encrypted integration values would no longer decrypt. Implement a key-version migration before rotation is exposed in the dashboard.

## Browser-safe values

A Supabase publishable/anon key may be used in a browser only with correct Row Level Security and least-privilege policies. No service-role or secret key may be shipped to the browser.
