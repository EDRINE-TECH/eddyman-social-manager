-- Refine workspace permissions for future business teams.
create or replace function public.is_workspace_editor(target_workspace uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (
  select 1 from public.workspace_members m
  where m.workspace_id = target_workspace
    and m.user_id = auth.uid()
    and m.role in ('owner','admin','editor')
) $$;

do $$
declare t text;
begin
  foreach t in array array['social_accounts','media_assets','posts','post_destinations','queue_settings','notification_events','website_widgets','backup_records']
  loop
    execute format('drop policy if exists tenant_member_access on public.%I', t);
    execute format('drop policy if exists tenant_member_read on public.%I', t);
    execute format('drop policy if exists tenant_editor_write on public.%I', t);
    execute format('create policy tenant_member_read on public.%I for select using (public.is_workspace_member(workspace_id))', t);
    execute format('create policy tenant_editor_write on public.%I for all using (public.is_workspace_editor(workspace_id)) with check (public.is_workspace_editor(workspace_id))', t);
  end loop;
end $$;

alter table public.publishing_attempts
  add column if not exists workspace_id uuid;

update public.publishing_attempts a
set workspace_id = d.workspace_id
from public.post_destinations d
where d.id = a.destination_id
  and a.workspace_id is null;

alter table public.publishing_attempts
  alter column workspace_id set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'publishing_attempts_workspace_id_fkey'
      and conrelid = 'public.publishing_attempts'::regclass
  ) then
    alter table public.publishing_attempts
      add constraint publishing_attempts_workspace_id_fkey
      foreign key (workspace_id) references public.workspaces(id) on delete cascade;
  end if;
end;
$$;

create index if not exists publishing_attempts_workspace_time_idx
  on public.publishing_attempts(workspace_id, attempted_at desc);

drop policy if exists tenant_member_access on public.publishing_attempts;
drop policy if exists tenant_member_read on public.publishing_attempts;
create policy tenant_member_read on public.publishing_attempts for select
using (public.is_workspace_member(workspace_id));

drop policy if exists post_media_member_access on public.post_media;
drop policy if exists post_media_member_read on public.post_media;
drop policy if exists post_media_editor_write on public.post_media;
create policy post_media_member_read on public.post_media for select
using (exists (select 1 from public.posts p where p.id = post_media.post_id and public.is_workspace_member(p.workspace_id)));
create policy post_media_editor_write on public.post_media for all
using (exists (select 1 from public.posts p where p.id = post_media.post_id and public.is_workspace_editor(p.workspace_id)))
with check (exists (select 1 from public.posts p where p.id = post_media.post_id and public.is_workspace_editor(p.workspace_id)));
