# EDDYMAN SOCIAL MANAGER

A standalone, responsive social-media management platform designed for Facebook Pages and Instagram, with a tenant-ready architecture for future business workspaces.

## Product principles

- Build the complete agreed product as one coherent application; do not ship a deliberately reduced MVP.
- Initial workspace: EDDYMAN TECHS. Architecture must isolate future businesses.
- No hardcoded business identity, Meta credentials, AI keys, email credentials, or tenant-specific settings.
- No audit-log feature in the initial product.
- Publishing history and uploaded media are retained until an administrator manually deletes them.
- Never automatically activate paid services or billing. Free-tier quotas must fail safely.
- AI is optional and must never choose social accounts or destinations.
- Facebook and Instagram publishing outcomes are independent.

## Planned architecture

- Web app: React + TypeScript + Vite.
- Backend/API and scheduled jobs: Cloudflare Workers.
- Platform control plane and initial tenant data: Supabase (PostgreSQL, Auth, Storage).
- Publishing: Meta Graph API, subject to Meta permissions, app review, account eligibility and supported media formats.
- Optional AI providers: configurable provider adapters (Gemini and compatible providers).
- Optional failure email: configurable email provider.

## Important credential/bootstrap design

The application must not contain secrets in source code or browser bundles. A deployment has a small, secure bootstrap configuration for its control-plane database and encryption key, provisioned as Cloudflare secrets during installation. The dashboard can manage tenant-level integrations (Meta, AI, email and, where enabled, tenant-specific data connections) through authenticated server endpoints. A running app cannot safely retrieve its own initial database credentials from the database it has not connected to; changing the control-plane Supabase project therefore requires a guided migration/redeployment step, not a normal text-field update. Privileged Supabase keys remain server-side only; browser access uses a publishable key with RLS.

## Development

Requirements: Node.js 20+, npm.

```bash
npm install
npm run dev
```

## Environment

Copy `.dev.vars.example` to `.dev.vars` for local Worker development and populate it locally. Never commit `.dev.vars` or real credentials.

## Status

Repository initialized. Implementation is underway. Features that depend on live Meta, Supabase, AI, email or deployment credentials must be connected and tested in their respective provider accounts before they can be considered operational.
