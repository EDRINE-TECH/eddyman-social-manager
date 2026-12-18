-- Retry failed destinations even after their parent post status is updated to failed.
-- Queued posts continue to respect the automatic queue master switch.
create or replace function public.claim_due_destinations(batch_size integer default 1)
returns setof public.post_destinations
language plpgsql
security definer
set search_path = public
as $$
begin
  if batch_size <= 0 then return; end if;
  return query
  with candidate as (
    select d.id
    from public.post_destinations d
    join public.posts p on p.id = d.post_id
    join public.queue_settings q on q.workspace_id = d.workspace_id
    where (
      d.status = 'pending'
      or (
        d.status = 'failed'
        and d.retry_count < 3
        and d.next_attempt_at is not null
        and d.next_attempt_at <= now()
      )
    )
      and q.emergency_stop = false
      and extract(isodow from (now() at time zone q.timezone))::integer = any(q.publishing_days)
      and (
        (p.status = 'scheduled' and p.scheduled_at <= now())
        or (
          p.status = 'queued'
          and q.automatic_enabled = true
          and not exists (
            select 1
            from public.posts earlier
            join public.post_destinations earlier_d on earlier_d.post_id = earlier.id
            where earlier.workspace_id = p.workspace_id
              and earlier.status in ('queued','failed','partial_failure')
              and earlier.queue_position < p.queue_position
              and (
                earlier_d.status in ('pending','publishing')
                or (
                  earlier_d.status = 'failed'
                  and earlier_d.retry_count < 3
                  and earlier_d.next_attempt_at is not null
                )
              )
          )
        )
        or (
          p.status in ('failed','partial_failure')
          and d.status = 'failed'
          and d.retry_count < 3
          and d.next_attempt_at is not null
          and d.next_attempt_at <= now()
          and (p.queue_position is null or q.automatic_enabled = true)
        )
      )
      and (
        select count(*)
        from public.post_destinations done
        where done.workspace_id = d.workspace_id
          and done.status in ('published','publishing')
          and coalesce(done.published_at, done.updated_at) >=
            (date_trunc('day', now() at time zone q.timezone) at time zone q.timezone)
      ) < q.shared_daily_limit
      and (
        select count(*)
        from public.post_destinations done_account
        where done_account.workspace_id = d.workspace_id
          and done_account.social_account_id = d.social_account_id
          and done_account.status in ('published','publishing')
          and coalesce(done_account.published_at, done_account.updated_at) >=
            (date_trunc('day', now() at time zone q.timezone) at time zone q.timezone)
      ) < q.per_account_daily_limit
    order by
      case when p.status = 'scheduled' then 0 else 1 end,
      coalesce(p.scheduled_at, p.created_at),
      coalesce(p.queue_position, 9223372036854775807),
      d.created_at
    limit 1
    for update of q, d skip locked
  )
  update public.post_destinations d
  set status = 'publishing',
      next_attempt_at = null,
      updated_at = now()
  from candidate c
  where d.id = c.id
  returning d.*;
end;
$$;

revoke all on function public.claim_due_destinations(integer) from public, anon, authenticated;
grant execute on function public.claim_due_destinations(integer) to service_role;
