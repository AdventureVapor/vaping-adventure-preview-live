-- Live rollout: atomic grouped storage; direct legacy INSERT denied.
begin;
create schema if not exists mva_new_account_internal;
revoke all on schema mva_new_account_internal from public, anon, authenticated;
grant usage on schema mva_new_account_internal to authenticated;

create or replace function mva_new_account_internal.initialize_group_storage(p_legacy jsonb, p_groups jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
set lock_timeout = '3s'
as $function$
declare
  account_id uuid := auth.uid();
  session_id uuid;
  account record;
  result jsonb;
  wrap_name text;
begin
  if account_id is null or auth.jwt()->>'session_id' is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  session_id := (auth.jwt()->>'session_id')::uuid;
  -- Only initialize the caller's own confirmed, non-anonymous account.
  select u.raw_app_meta_data, u.email_confirmed_at, u.is_anonymous, u.banned_until
    into account from auth.users u where u.id = account_id for update;
  if not found or account.email_confirmed_at is null or coalesce(account.is_anonymous,false)
    or (account.banned_until is not null and account.banned_until > now())
    or not exists (select 1 from auth.sessions s where s.id = session_id and s.user_id = account_id
       and (s.not_after is null or s.not_after > now())) then
    raise exception 'Confirmed active account required' using errcode = '42501';
  end if;
  -- No updates, resets or migration of existing accounts via this RPC.
  if account.raw_app_meta_data->'mva_preview_runtime' = 'true'::jsonb
    or account.raw_app_meta_data->'mva_legacy_writes_blocked' = 'true'::jsonb
    or exists (select 1 from public.mva_saves where user_id=account_id)
    or exists (select 1 from public.mva_data where user_id=account_id) then
    raise exception 'MVA_STORAGE_ALREADY_EXISTS' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_legacy) is distinct from 'object'
    or p_legacy->>'v' is distinct from '2'
    or p_legacy->'envelope'->>'v' is distinct from '1'
    or coalesce(p_legacy->>'iv','') = ''
    or coalesce(p_legacy->>'ciphertext','') = '' then
    raise exception 'Invalid encrypted envelope' using errcode = '22023';
  end if;
  foreach wrap_name in array array['password','recovery'] loop
    if jsonb_typeof(p_legacy->'envelope'->wrap_name) is distinct from 'object'
      or coalesce(p_legacy->'envelope'->wrap_name->>'salt','') = ''
      or coalesce(p_legacy->'envelope'->wrap_name->>'iv','') = ''
      or coalesce(p_legacy->'envelope'->wrap_name->>'ciphertext','') = '' then
      raise exception 'Invalid key wrap' using errcode = '22023';
    end if;
  end loop;
  if jsonb_typeof(p_groups) is distinct from 'array' then
    raise exception 'Invalid group package' using errcode = '22023';
  end if;
  if jsonb_array_length(p_groups) <> 7 or exists (
      select 1 from jsonb_array_elements(p_groups) g
      where g->>'p_expected_revision' is distinct from '0') then
    raise exception 'Exactly seven new groups required' using errcode = '22023';
  end if;
  -- Existing triggers serialize against the account row locked above.
  -- Existing mva_write_data_batch validates types, distinctness, encryption format and revisions.
  insert into public.mva_saves(user_id,payload,updated_at) values (account_id,p_legacy,now());
  update auth.users set raw_app_meta_data=coalesce(raw_app_meta_data,'{}'::jsonb)
    || '{"mva_preview_runtime":true}'::jsonb where id=account_id;
  result := public.mva_write_data_batch(p_groups);
  if (select count(*) from public.mva_data where user_id=account_id and revision=1) <> 7 then
    raise exception 'Incomplete initial groups' using errcode = 'P0001';
  end if;
  update auth.users set raw_app_meta_data=coalesce(raw_app_meta_data,'{}'::jsonb)
    || '{"mva_legacy_writes_blocked":true}'::jsonb where id=account_id;
  return result;
end;
$function$;
revoke all on function mva_new_account_internal.initialize_group_storage(jsonb,jsonb) from public, anon, authenticated;
grant execute on function mva_new_account_internal.initialize_group_storage(jsonb,jsonb) to authenticated;
create or replace function public.mva_initialize_group_storage(p_legacy jsonb,p_groups jsonb)
returns jsonb
language sql
security invoker
set search_path = ''
as $function$
  select mva_new_account_internal.initialize_group_storage(p_legacy,p_groups);
$function$;
revoke all on function public.mva_initialize_group_storage(jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.mva_initialize_group_storage(jsonb,jsonb) to authenticated;
-- All existing live accounts are already locked. New accounts must use the RPC.
create policy mva_no_direct_legacy_insert on public.mva_saves
as restrictive for insert to authenticated with check (false);
commit;