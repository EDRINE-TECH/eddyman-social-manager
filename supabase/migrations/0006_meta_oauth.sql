-- Server-only, short-lived OAuth state records for Meta account connection.
create table if not exists public.meta_oauth_states (
  id uuid primary key default gen_random_uuid(),
  state_hash text not null unique,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  redirect_uri text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists meta_oauth_states_expiry_idx on public.meta_oauth_states(expires_at);
alter table public.meta_oauth_states enable row level security;
revoke all on public.meta_oauth_states from anon, authenticated;
grant all on public.meta_oauth_states to service_role;
