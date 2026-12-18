-- Store the workspace on each publishing attempt for tenant-scoped reporting and notification.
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
