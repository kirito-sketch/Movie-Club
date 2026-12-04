-- Phase 1 functions. Client-callable functions check the caller's role themselves.
-- Functions that redeem codes are callable only by the service role (server routes),
-- because the routes enforce the attempt limit (PRD 8.2, 8.19).

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------

-- For someone starting without an invite (PRD 7.19). Idempotent per device.
create function public.create_profile(p_name text, p_avatar_path text default null, p_avatar_preset text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile uuid;
begin
  if v_uid is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  select profile_id into v_profile from public.profile_sessions where auth_uid = v_uid;
  if v_profile is not null then
    return v_profile;
  end if;
  if p_avatar_path is not null and split_part(p_avatar_path, '/', 1) <> v_uid::text then
    raise exception 'bad_avatar_path' using errcode = '22023';
  end if;
  insert into public.profiles (display_name, avatar_path, avatar_preset)
  values (btrim(p_name), p_avatar_path, p_avatar_preset)
  returning id into v_profile;
  insert into public.profile_sessions (auth_uid, profile_id) values (v_uid, v_profile);
  return v_profile;
end;
$$;

-- ---------------------------------------------------------------------------
-- Groups
-- ---------------------------------------------------------------------------

create function private.preset_modes(p_preset text, out pick_mode text, out vote_mode text, out reveal_rule text)
language sql
immutable
set search_path = ''
as $$
  select case p_preset when 'small' then 'everyone' when 'medium' then 'rotation' else 'nominate' end,
         case p_preset when 'small' then 'ranked' else 'stars' end,
         case p_preset when 'small' then 'all_or_deadline' else 'share_or_deadline' end;
$$;

create function public.create_group(
  p_name text,
  p_tagline text default null,
  p_cover_path text default null,
  p_size_preset text default 'small',
  p_timezone text default 'Asia/Kolkata',
  p_schedule jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile uuid := private.current_profile_id();
  v_modes record;
  v_group uuid;
begin
  if v_profile is null then
    raise exception 'no_profile' using errcode = '42501';
  end if;
  if p_cover_path is not null and split_part(p_cover_path, '/', 1) <> auth.uid()::text then
    raise exception 'bad_cover_path' using errcode = '22023';
  end if;
  select * into v_modes from private.preset_modes(p_size_preset);

  insert into public.groups (
    name, tagline, cover_path, timezone, size_preset, pick_mode, vote_mode, reveal_rule, created_by,
    week_start_dow, week_start_time, picks_close_dow, picks_close_time,
    vote_close_dow, vote_close_time, reveal_dow, reveal_time
  ) values (
    btrim(p_name), nullif(btrim(p_tagline), ''), p_cover_path, p_timezone, p_size_preset,
    v_modes.pick_mode, v_modes.vote_mode, v_modes.reveal_rule, v_profile,
    coalesce((p_schedule ->> 'week_start_dow')::smallint, 1),
    coalesce((p_schedule ->> 'week_start_time')::time, '00:00'),
    coalesce((p_schedule ->> 'picks_close_dow')::smallint, 2),
    coalesce((p_schedule ->> 'picks_close_time')::time, '21:00'),
    coalesce((p_schedule ->> 'vote_close_dow')::smallint, 3),
    coalesce((p_schedule ->> 'vote_close_time')::time, '21:00'),
    coalesce((p_schedule ->> 'reveal_dow')::smallint, 7),
    coalesce((p_schedule ->> 'reveal_time')::time, '21:00')
  ) returning id into v_group;

  insert into public.memberships (group_id, profile_id, role) values (v_group, v_profile, 'owner');
  return v_group;
end;
$$;

create function public.regenerate_invite_token(p_group uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token text := translate(encode(extensions.gen_random_bytes(9), 'base64'), '+/=', 'xy');
begin
  if not private.is_admin(p_group) then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  update public.groups set invite_token = v_token where id = p_group;
  return v_token;
end;
$$;

create function public.delete_group(p_group uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_owner(p_group) then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  update public.groups set deleted_at = now() where id = p_group;
end;
$$;

-- ---------------------------------------------------------------------------
-- Personal invite codes (PRD 8.2)
-- ---------------------------------------------------------------------------

create function private.active_member_count(p_group uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int from public.memberships where group_id = p_group and status = 'active';
$$;

create function public.create_invite(p_group uuid, p_made_for text)
returns public.invites
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile uuid := private.current_profile_id();
  v_group public.groups;
  v_invite public.invites;
begin
  select * into v_group from public.groups where id = p_group and deleted_at is null;
  if v_group.id is null or not private.is_member(p_group) then
    raise exception 'not_member' using errcode = '42501';
  end if;
  if not private.is_admin(p_group) and not v_group.member_invites then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_group.member_cap is not null and private.active_member_count(p_group) >= v_group.member_cap then
    raise exception 'group_full' using errcode = 'P0001';
  end if;

  for i in 1 .. 10 loop
    begin
      insert into public.invites (group_id, code, made_for, created_by, expires_at)
      values (p_group, private.random_code(6), btrim(p_made_for), v_profile,
              now() + make_interval(hours => v_group.code_expiry_hours))
      returning * into v_invite;
      return v_invite;
    exception when unique_violation then
      -- extremely rare collision: try another code
    end;
  end loop;
  raise exception 'code_generation_failed';
end;
$$;

create function public.revoke_invite(p_invite uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invite public.invites;
begin
  select * into v_invite from public.invites where id = p_invite;
  if v_invite.id is null
     or not (private.is_admin(v_invite.group_id)
             or (v_invite.created_by = private.current_profile_id() and private.is_member(v_invite.group_id))) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.invites set status = 'revoked' where id = p_invite and status = 'waiting';
end;
$$;

-- What the invite page may show before a code is entered (PRD 7.1). Server only.
create function public.invite_page(p_token text, p_by uuid default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'group_id', g.id,
    'name', g.name,
    'tagline', g.tagline,
    'cover_path', g.cover_path,
    'cover_backdrop_path', g.cover_backdrop_path,
    'inviter', coalesce(
      (select p.display_name from public.memberships m join public.profiles p on p.id = m.profile_id
        where m.group_id = g.id and m.profile_id = p_by and m.status = 'active'),
      (select p.display_name from public.memberships m join public.profiles p on p.id = m.profile_id
        where m.group_id = g.id and m.role = 'owner' and m.status = 'active')
    )
  )
  from public.groups g
  where g.invite_token = p_token and g.deleted_at is null;
$$;

-- Status of a code without using it. Server only.
create function public.check_invite(p_token text, p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_group public.groups;
  v_invite public.invites;
  v_inviter text;
begin
  select * into v_group from public.groups where invite_token = p_token and deleted_at is null;
  if v_group.id is null then
    return jsonb_build_object('status', 'no_group');
  end if;
  select * into v_invite from public.invites
  where group_id = v_group.id and code = upper(btrim(p_code));
  if v_invite.id is null then
    return jsonb_build_object('status', 'wrong');
  end if;
  select display_name into v_inviter from public.profiles where id = v_invite.created_by;
  if v_invite.status = 'revoked' then
    return jsonb_build_object('status', 'revoked', 'inviter', v_inviter);
  elsif v_invite.status = 'used' then
    return jsonb_build_object('status', 'used', 'inviter', v_inviter);
  elsif v_invite.expires_at <= now() then
    return jsonb_build_object('status', 'expired', 'inviter', v_inviter);
  elsif v_group.member_cap is not null and private.active_member_count(v_group.id) >= v_group.member_cap then
    return jsonb_build_object('status', 'full', 'inviter', v_inviter);
  end if;
  return jsonb_build_object('status', 'ok', 'inviter', v_inviter, 'made_for', v_invite.made_for);
end;
$$;

-- Use a code: creates or reuses the device's profile and adds the membership. Server only.
create function public.redeem_invite(
  p_token text,
  p_code text,
  p_auth_uid uuid,
  p_name text default null,
  p_avatar_path text default null,
  p_avatar_preset text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_check jsonb := public.check_invite(p_token, p_code);
  v_group public.groups;
  v_invite public.invites;
  v_profile uuid;
  v_membership public.memberships;
begin
  if v_check ->> 'status' <> 'ok' then
    return v_check;
  end if;
  select * into v_group from public.groups where invite_token = p_token;
  select * into v_invite from public.invites
  where group_id = v_group.id and code = upper(btrim(p_code)) for update;
  if v_invite.status <> 'waiting' then
    return jsonb_build_object('status', v_invite.status);
  end if;

  select profile_id into v_profile from public.profile_sessions where auth_uid = p_auth_uid;
  if v_profile is not null then
    if exists (select 1 from public.blocks where group_id = v_group.id and profile_id = v_profile) then
      return jsonb_build_object('status', 'blocked');
    end if;
    select * into v_membership from public.memberships where group_id = v_group.id and profile_id = v_profile;
    if v_membership.status = 'active' then
      -- Already in: go straight to Group home and keep the code for someone else.
      return jsonb_build_object('status', 'already_member', 'group_id', v_group.id, 'profile_id', v_profile);
    end if;
  else
    if p_name is null or char_length(btrim(p_name)) not between 2 and 30 then
      return jsonb_build_object('status', 'needs_profile');
    end if;
    if p_avatar_path is not null and split_part(p_avatar_path, '/', 1) <> p_auth_uid::text then
      return jsonb_build_object('status', 'bad_avatar_path');
    end if;
    insert into public.profiles (display_name, avatar_path, avatar_preset)
    values (btrim(p_name), p_avatar_path, p_avatar_preset)
    returning id into v_profile;
    insert into public.profile_sessions (auth_uid, profile_id) values (p_auth_uid, v_profile);
  end if;

  insert into public.memberships (group_id, profile_id, role, status, joined_at, invited_by, invite_id)
  values (v_group.id, v_profile, 'member', 'active', now(), v_invite.created_by, v_invite.id)
  on conflict (group_id, profile_id) do update
    set status = 'active', role = 'member', joined_at = now(), left_at = null,
        invited_by = excluded.invited_by, invite_id = excluded.invite_id;

  update public.invites set status = 'used', used_by = v_profile, used_at = now() where id = v_invite.id;
  return jsonb_build_object('status', 'ok', 'group_id', v_group.id, 'profile_id', v_profile);
end;
$$;

-- ---------------------------------------------------------------------------
-- Device codes and recovery codes (PRD 7.2)
-- ---------------------------------------------------------------------------

create function public.create_device_code()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile uuid := private.current_profile_id();
  v_code text;
  v_expires timestamptz := now() + interval '10 minutes';
begin
  if v_profile is null then
    raise exception 'no_profile' using errcode = '42501';
  end if;
  update public.device_codes set expires_at = now()
  where profile_id = v_profile and used_at is null and expires_at > now();
  for i in 1 .. 10 loop
    v_code := private.random_code(8);
    begin
      insert into public.device_codes (profile_id, code_hash, expires_at)
      values (v_profile, private.hash_code(v_code), v_expires);
      return jsonb_build_object('code', v_code, 'expires_at', v_expires);
    exception when unique_violation then
    end;
  end loop;
  raise exception 'code_generation_failed';
end;
$$;

create function public.create_recovery_code(p_group uuid, p_profile uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
  v_needs boolean;
  v_id uuid;
  v_expires timestamptz := now() + interval '24 hours';
begin
  if not private.is_admin(p_group) then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  if not exists (select 1 from public.memberships where group_id = p_group and profile_id = p_profile and status = 'active') then
    raise exception 'not_a_member' using errcode = 'P0001';
  end if;
  v_needs := private.active_member_count(p_group) >= 9;
  for i in 1 .. 10 loop
    v_code := private.random_code(8);
    begin
      insert into public.recovery_codes (group_id, profile_id, code_hash, issued_by, needs_approval, expires_at)
      values (p_group, p_profile, private.hash_code(v_code), private.current_profile_id(), v_needs, v_expires)
      returning id into v_id;
      return jsonb_build_object('id', v_id, 'code', v_code, 'needs_approval', v_needs, 'expires_at', v_expires);
    exception when unique_violation then
    end;
  end loop;
  raise exception 'code_generation_failed';
end;
$$;

-- In groups of 9 or more a second admin must approve (PRD 7.2).
create function public.approve_recovery_code(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rc public.recovery_codes;
begin
  select * into v_rc from public.recovery_codes where id = p_id;
  if v_rc.id is null or not private.is_admin(v_rc.group_id) then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  if v_rc.issued_by = private.current_profile_id() then
    raise exception 'needs_second_admin' using errcode = '42501';
  end if;
  update public.recovery_codes set approved_by = private.current_profile_id(), approved_at = now()
  where id = p_id and approved_by is null;
end;
$$;

-- "I'm already a member": a device code or a recovery code links this device. Server only.
create function public.redeem_member_code(p_code text, p_auth_uid uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash text := private.hash_code(p_code);
  v_dc public.device_codes;
  v_rc public.recovery_codes;
  v_profile uuid;
begin
  if exists (select 1 from public.profile_sessions where auth_uid = p_auth_uid) then
    return jsonb_build_object('status', 'has_profile');
  end if;

  select * into v_dc from public.device_codes where code_hash = v_hash for update;
  if v_dc.id is not null then
    if v_dc.used_at is not null then return jsonb_build_object('status', 'used'); end if;
    if v_dc.expires_at <= now() then return jsonb_build_object('status', 'expired'); end if;
    v_profile := v_dc.profile_id;
    update public.device_codes set used_at = now(), used_by_auth_uid = p_auth_uid where id = v_dc.id;
    insert into public.profile_sessions (auth_uid, profile_id) values (p_auth_uid, v_profile);
    return jsonb_build_object('status', 'ok', 'kind', 'device', 'profile_id', v_profile);
  end if;

  select * into v_rc from public.recovery_codes where code_hash = v_hash for update;
  if v_rc.id is null then return jsonb_build_object('status', 'wrong'); end if;
  if v_rc.used_at is not null then return jsonb_build_object('status', 'used'); end if;
  if v_rc.expires_at <= now() then return jsonb_build_object('status', 'expired'); end if;
  if v_rc.needs_approval and v_rc.approved_by is null then
    return jsonb_build_object('status', 'pending_approval');
  end if;
  if not exists (select 1 from public.memberships
                 where group_id = v_rc.group_id and profile_id = v_rc.profile_id and status = 'active') then
    return jsonb_build_object('status', 'revoked');
  end if;
  update public.recovery_codes set used_at = now(), used_by_auth_uid = p_auth_uid where id = v_rc.id;
  insert into public.profile_sessions (auth_uid, profile_id) values (p_auth_uid, v_rc.profile_id);
  return jsonb_build_object('status', 'ok', 'kind', 'recovery', 'profile_id', v_rc.profile_id, 'group_id', v_rc.group_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Members and roles (PRD section 3, 8.19)
-- ---------------------------------------------------------------------------

create function public.set_member_role(p_group uuid, p_profile uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_owner(p_group) then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  if p_role not in ('admin', 'member') then
    raise exception 'bad_role' using errcode = '22023';
  end if;
  update public.memberships set role = p_role
  where group_id = p_group and profile_id = p_profile and status = 'active' and role <> 'owner';
  if not found then
    raise exception 'not_a_member' using errcode = 'P0001';
  end if;
end;
$$;

create function public.remove_member(p_group uuid, p_profile uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_target public.memberships;
begin
  if not private.is_admin(p_group) then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  select * into v_target from public.memberships
  where group_id = p_group and profile_id = p_profile and status = 'active';
  if v_target.profile_id is null then
    raise exception 'not_a_member' using errcode = 'P0001';
  end if;
  if v_target.role = 'owner' or (v_target.role = 'admin' and not private.is_owner(p_group)) then
    raise exception 'cannot_remove' using errcode = '42501';
  end if;
  update public.memberships set status = 'removed', left_at = now()
  where group_id = p_group and profile_id = p_profile;
  insert into public.blocks (group_id, profile_id, blocked_by)
  values (p_group, p_profile, private.current_profile_id())
  on conflict do nothing;
end;
$$;

create function public.unblock_member(p_group uuid, p_profile uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin(p_group) then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  delete from public.blocks where group_id = p_group and profile_id = p_profile;
end;
$$;

create function public.transfer_ownership(p_group uuid, p_profile uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
begin
  if not private.is_owner(p_group) then
    raise exception 'not_owner' using errcode = '42501';
  end if;
  if p_profile = v_me or not exists (
    select 1 from public.memberships where group_id = p_group and profile_id = p_profile and status = 'active'
  ) then
    raise exception 'not_a_member' using errcode = 'P0001';
  end if;
  update public.memberships set role = 'admin' where group_id = p_group and profile_id = v_me;
  update public.memberships set role = 'owner' where group_id = p_group and profile_id = p_profile;
end;
$$;

-- Leaving: an owner may name the next owner; otherwise the longest-serving admin,
-- then the longest-serving member, takes over. The last person out closes the group.
create function public.leave_group(p_group uuid, p_next_owner uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
  v_role text;
  v_next uuid;
begin
  select role into v_role from public.memberships
  where group_id = p_group and profile_id = v_me and status = 'active';
  if v_role is null then
    raise exception 'not_member' using errcode = '42501';
  end if;

  update public.memberships set status = 'left', left_at = now(),
    role = case when role = 'owner' then 'member' else role end
  where group_id = p_group and profile_id = v_me;

  if v_role = 'owner' then
    select profile_id into v_next from public.memberships
    where group_id = p_group and status = 'active'
      and (p_next_owner is null or profile_id = p_next_owner)
    order by (role = 'admin') desc, joined_at asc
    limit 1;
    if v_next is null and p_next_owner is not null then
      select profile_id into v_next from public.memberships
      where group_id = p_group and status = 'active'
      order by (role = 'admin') desc, joined_at asc
      limit 1;
    end if;
    if v_next is null then
      update public.groups set deleted_at = now() where id = p_group;
    else
      update public.memberships set role = 'owner' where group_id = p_group and profile_id = v_next;
    end if;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------

revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.create_profile(text, text, text),
  public.create_group(text, text, text, text, text, jsonb),
  public.regenerate_invite_token(uuid),
  public.delete_group(uuid),
  public.create_invite(uuid, text),
  public.revoke_invite(uuid),
  public.create_device_code(),
  public.create_recovery_code(uuid, uuid),
  public.approve_recovery_code(uuid),
  public.set_member_role(uuid, uuid, text),
  public.remove_member(uuid, uuid),
  public.unblock_member(uuid, uuid),
  public.transfer_ownership(uuid, uuid),
  public.leave_group(uuid, uuid)
to authenticated;

-- Server-only: the routes in app/api enforce the attempt limit before calling these.
revoke execute on function
  public.invite_page(text, uuid),
  public.check_invite(text, text),
  public.redeem_invite(text, text, uuid, text, text, text),
  public.redeem_member_code(text, uuid)
from authenticated;
grant execute on function
  public.invite_page(text, uuid),
  public.check_invite(text, text),
  public.redeem_invite(text, text, uuid, text, text, text),
  public.redeem_member_code(text, uuid)
to service_role;
