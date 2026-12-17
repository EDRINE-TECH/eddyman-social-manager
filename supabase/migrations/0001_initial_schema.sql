-- EDDYMAN SOCIAL MANAGER: initial multi-workspace schema
-- Apply using Supabase SQL Editor. Never commit real keys or tokens.

create extension if not exists pgcrypto;

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  timezone text not null default 'Africa/Kampala',
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner','admin','editor','viewer')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create table if not exists public.workspace_integrations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  provider text not null check (provider in ('meta','supabase_tenant','ai_gemini','ai_openai_compatible','email')),
  display_name text,
  encrypted_payload text not null,
  iv text not null,
  encryption_version integer not null default 1,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, provider)
);

create table if not exists public.social_accounts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  platform text not null check (platform in ('facebook','instagram')),
  external_account_id text not null,
  account_name text not null,
  account_type text,
  status text not null default 'connected' check (status in ('connected','expired','revoked','error')),
  token_reference text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, platform, external_account_id)
);

create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  storage_path text not null,
  file_name text not null,
  mime_type text not null,
  file_size bigint not null default 0,
  media_type text not null check (media_type in ('image','video','other')),
  category text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (workspace_id, storage_path)
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  title text,
  content_type text not null check (content_type in ('text','image','carousel','video','reel','story')),
  caption text not null default '',
  hashtags text[] not null default '{}',
  category text,
  status text not null default 'draft' check (status in ('draft','scheduled','queued','publishing','published','partial_failure','failed','paused')),
  preparation_mode text not null default 'approval_first' check (preparation_mode in ('approval_first','automatic_preparation')),
  scheduled_at timestamptz,
  original_scheduled_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.post_media (
  post_id uuid not null references public.posts(id) on delete cascade,
  media_id uuid not null references public.media_assets(id) on delete restrict,
  position integer not null default 0,
  primary key (post_id, media_id)
);

create table if not exists public.post_destinations (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  social_account_id uuid not null references public.social_accounts(id) on delete restrict,
  destination text not null check (destination in ('feed','story','reel')),
  platform_caption text,
  status text not null default 'pending' check (status in ('pending','publishing','published','failed','unsupported','skipped')),
  external_post_id text,
  error_code text,
  error_message text,
  published_at timestamptz,
  retry_count integer not null default 0 check (retry_count between 0 and 3),
  next_attempt_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.publishing_attempts (
  id uuid primary key default gen_random_uuid(),
  destination_id uuid not null references public.post_destinations(id) on delete cascade,
  attempt_number integer not null,
  outcome text not null check (outcome in ('success','temporary_failure','permanent_failure','unsupported')),
  error_code text,
  error_message text,
  attempted_at timestamptz not null default now(),
  unique (destination_id, attempt_number)
);

create table if not exists public.queue_settings (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  automatic_enabled boolean not null default false,
  emergency_stop boolean not null default false,
  shared_daily_limit integer not null default 3 check (shared_daily_limit > 0),
  per_account_daily_limit integer not null default 2 check (per_account_daily_limit > 0),
  publishing_days integer[] not null default '{1,2,3,4,5}',
  timezone text not null default 'Africa/Kampala',
  updated_at timestamptz not null default now()
);

create table if not exists public.notification_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  kind text not null,
  title text not null,
  message text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.website_widgets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  public_key_hash text not null unique,
  allowed_domains text[] not null default '{}',
  selected_accounts uuid[] not null default '{}',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.backup_records (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  storage_path text not null,
  status text not null default 'ready',
  created_at timestamptz not null default now()
);

create index if not exists posts_workspace_schedule_idx on public.posts(workspace_id, scheduled_at);
create index if not exists destinations_due_idx on public.post_destinations(status, next_attempt_at);
create index if not exists media_workspace_created_idx on public.media_assets(workspace_id, created_at desc);
create index if not exists notifications_workspace_created_idx on public.notification_events(workspace_id, created_at desc);

alter table public.publishing_attempts add column if not exists workspace_id uuid references public.workspaces(id) on delete cascade;

-- RLS is enabled on every tenant-owned table. Workspace access is membership-based.
do $$
declare t text;
begin
  foreach t in array array['workspaces','workspace_members','workspace_integrations','social_accounts','media_assets','posts','post_destinations','publishing_attempts','queue_settings','notification_events','website_widgets','backup_records']
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

create or replace function public.is_workspace_member(target_workspace uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.workspace_members m where m.workspace_id = target_workspace and m.user_id = auth.uid()) $$;

create or replace function public.is_workspace_admin(target_workspace uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.workspace_members m where m.workspace_id = target_workspace and m.user_id = auth.uid() and m.role in ('owner','admin')) $$;

drop policy if exists workspace_member_read on public.workspaces;
create policy workspace_member_read on public.workspaces for select using (public.is_workspace_member(id));
drop policy if exists workspace_admin_update on public.workspaces;
create policy workspace_admin_update on public.workspaces for update using (public.is_workspace_admin(id)) with check (public.is_workspace_admin(id));

drop policy if exists member_read_members on public.workspace_members;
create policy member_read_members on public.workspace_members for select using (public.is_workspace_member(workspace_id));
drop policy if exists admin_manage_members on public.workspace_members;
create policy admin_manage_members on public.workspace_members for all using (public.is_workspace_admin(workspace_id)) with check (public.is_workspace_admin(workspace_id));

-- Integration secrets are server-only. Browser clients receive no direct table access.
drop policy if exists integrations_no_browser_access on public.workspace_integrations;
create policy integrations_no_browser_access on public.workspace_integrations for all using (false) with check (false);

-- Standard workspace-scoped access for non-secret business data.
do $$
declare t text;
begin
  foreach t in array array['social_accounts','media_assets','posts','post_destinations','publishing_attempts','queue_settings','notification_events','website_widgets','backup_records']
  loop
    execute format('drop policy if exists tenant_member_access on public.%I', t);
    execute format('create policy tenant_member_access on public.%I for all using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id))', t);
  end loop;
end $$;

-- Publishing attempts carry workspace_id for efficient tenant-scoped queries.
create index if not exists publishing_attempts_workspace_idx on public.publishing_attempts(workspace_id);

-- Join table policies derive tenant ownership from the parent post.
alter table public.post_media enable row level security;
drop policy if exists post_media_member_access on public.post_media;
create policy post_media_member_access on public.post_media for all
using (exists (select 1 from public.posts p where p.id = post_media.post_id and public.is_workspace_member(p.workspace_id)))
with check (exists (select 1 from public.posts p where p.id = post_media.post_id and public.is_workspace_member(p.workspace_id)));
