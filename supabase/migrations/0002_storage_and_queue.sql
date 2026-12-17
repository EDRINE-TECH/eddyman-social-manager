-- Storage bucket, queue ordering and safe due-job claiming.
alter table public.posts add column if not exists queue_position bigint;
alter table public.post_destinations add column if not exists idempotency_key uuid not null default gen_random_uuid();
create unique index if not exists post_destinations_idempotency_idx on public.post_destinations(idempotency_key);
create index if not exists posts_queue_order_idx on public.posts(workspace_id, queue_position) where status = 'queued';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('workspace-media', 'workspace-media', false, 52428800,
  array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/quicktime','video/webm'])
on conflict (id) do nothing;

drop policy if exists workspace_media_read on storage.objects;
create policy workspace_media_read on storage.objects for select to authenticated
using (bucket_id = 'workspace-media' and exists (
  select 1 from public.workspace_members m
  where m.workspace_id::text = (storage.foldername(name))[1] and m.user_id = auth.uid()
));

drop policy if exists workspace_media_insert on storage.objects;
create policy workspace_media_insert on storage.objects for insert to authenticated
with check (bucket_id = 'workspace-media' and exists (
  select 1 from public.workspace_members m
  where m.workspace_id::text = (storage.foldername(name))[1] and m.user_id = auth.uid()
));

drop policy if exists workspace_media_update on storage.objects;
create policy workspace_media_update on storage.objects for update to authenticated
using (bucket_id = 'workspace-media' and exists (
  select 1 from public.workspace_members m
  where m.workspace_id::text = (storage.foldername(name))[1] and m.user_id = auth.uid()
))
with check (bucket_id = 'workspace-media' and exists (
  select 1 from public.workspace_members m
  where m.workspace_id::text = (storage.foldername(name))[1] and m.user_id = auth.uid()
));

drop policy if exists workspace_media_delete on storage.objects;
create policy workspace_media_delete on storage.objects for delete to authenticated
using (bucket_id = 'workspace-media' and exists (
  select 1 from public.workspace_members m
  where m.workspace_id::text = (storage.foldername(name))[1] and m.user_id = auth.uid()
));

-- Claims due platform destinations atomically. The Worker performs Meta publishing
-- after this claim and records each result independently. Emergency stop always wins.
create or replace function public.claim_due_destinations(batch_size integer default 10)
returns setof public.post_destinations
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  with candidates as (
    select d.id
    from public.post_destinations d
    join public.posts p on p.id = d.post_id
    join public.queue_settings q on q.workspace_id = d.workspace_id
    where d.status in ('pending','failed')
      and d.retry_count < 3
      and (d.status = 'pending' or d.next_attempt_at is not null)
      and coalesce(d.next_attempt_at, now()) <= now()
      and q.emergency_stop = false
      and (
        (p.status = 'scheduled' and p.scheduled_at <= now())
        or (p.status = 'queued' and q.automatic_enabled = true)
      )
      and (
        select count(*) from public.post_destinations done
        where done.workspace_id = d.workspace_id
          and done.status = 'published'
          and done.published_at >= (
            date_trunc('day', now() at time zone q.timezone) at time zone q.timezone
          )
      ) < q.shared_daily_limit
      and (
        select count(*) from public.post_destinations done_account
        where done_account.workspace_id = d.workspace_id
          and done_account.social_account_id = d.social_account_id
          and done_account.status = 'published'
          and done_account.published_at >= (
            date_trunc('day', now() at time zone q.timezone) at time zone q.timezone
          )
      ) < q.per_account_daily_limit
    order by coalesce(p.scheduled_at, p.created_at), coalesce(p.queue_position, 9223372036854775807), d.created_at
    for update of d skip locked
    limit greatest(1, least(batch_size, 50))
  )
  update public.post_destinations d
  set status = 'publishing', updated_at = now()
  from candidates c
  where d.id = c.id
  returning d.*;
end;
$$;

revoke all on function public.claim_due_destinations(integer) from public, anon, authenticated;
grant execute on function public.claim_due_destinations(integer) to service_role;
