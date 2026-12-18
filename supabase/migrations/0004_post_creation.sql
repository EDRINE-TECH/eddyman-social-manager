-- Post creation is atomic: the post and all selected platform destinations are inserted together.
create or replace function public.create_workspace_post(
  p_workspace_id uuid,
  p_user_id uuid,
  p_title text,
  p_content_type text,
  p_caption text,
  p_hashtags text[],
  p_category text,
  p_status text,
  p_scheduled_at timestamptz,
  p_destinations jsonb
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  new_post_id uuid;
  next_position bigint;
  destination_item jsonb;
  account_id uuid;
  destination_name text;
begin
  if p_status not in ('draft','scheduled','queued') then raise exception 'Unsupported initial post status'; end if;
  if p_status = 'scheduled' and p_scheduled_at is null then raise exception 'Scheduled posts require a scheduled date and time'; end if;
  if p_content_type not in ('text','image','carousel','video','reel','story') then raise exception 'Unsupported content type'; end if;
  if jsonb_typeof(coalesce(p_destinations, '[]'::jsonb)) <> 'array' then raise exception 'Destinations must be an array'; end if;
  if p_status <> 'draft' and jsonb_array_length(coalesce(p_destinations, '[]'::jsonb)) = 0 then raise exception 'At least one destination is required'; end if;

  select coalesce(max(queue_position), 0) + 1 into next_position
  from public.posts where workspace_id = p_workspace_id;

  insert into public.posts (workspace_id,title,content_type,caption,hashtags,category,status,scheduled_at,queue_position,created_by)
  values (p_workspace_id,nullif(left(coalesce(p_title,''),160),''),p_content_type,coalesce(p_caption,''),coalesce(p_hashtags,'{}'),
    nullif(left(coalesce(p_category,''),80),''),p_status,p_scheduled_at,
    case when p_status = 'queued' then next_position else null end,p_user_id)
  returning id into new_post_id;

  for destination_item in select value from jsonb_array_elements(coalesce(p_destinations, '[]'::jsonb))
  loop
    account_id := (destination_item->>'social_account_id')::uuid;
    destination_name := destination_item->>'destination';
    if destination_name not in ('feed','story','reel') then raise exception 'Unsupported destination'; end if;
    if not exists (select 1 from public.social_accounts where id=account_id and workspace_id=p_workspace_id and status='connected') then
      raise exception 'A selected social account is unavailable or disconnected';
    end if;
    insert into public.post_destinations(post_id,workspace_id,social_account_id,destination,platform_caption)
    values(new_post_id,p_workspace_id,account_id,destination_name,nullif(destination_item->>'caption',''));
  end loop;
  return new_post_id;
end;
$$;
revoke all on function public.create_workspace_post(uuid,uuid,text,text,text,text[],text,text,timestamptz,jsonb) from public,anon,authenticated;
grant execute on function public.create_workspace_post(uuid,uuid,text,text,text,text[],text,text,timestamptz,jsonb) to service_role;
