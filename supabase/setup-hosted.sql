-- Movie Club: the whole database in one paste, for the Supabase SQL Editor.
-- Built from supabase/migrations (no demo data). Run it once, on a new project.
-- Rebuild after a new migration: cat supabase/migrations/*.sql (see docs/DEPLOY.md).

-- ===== supabase/migrations/20261204000100_core.sql =====
-- Phase 1 core: people, groups, memberships, invites, device and recovery codes.
-- Privacy rule: every group-owned table carries group_id and RLS allows only active members.
-- See docs/PLAN.md section 3.

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Person zone
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  display_name text not null check (char_length(btrim(display_name)) between 2 and 30),
  avatar_path text,
  avatar_preset text,
  country text not null default 'IN' check (country ~ '^[A-Z]{2}$'),
  top_title_ids uuid[] not null default '{}' check (cardinality(top_title_ids) <= 4),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- One row per device: an anonymous auth user maps to one profile (PLAN section 2).
create table public.profile_sessions (
  auth_uid uuid primary key references auth.users (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  device_label text check (char_length(device_label) <= 60),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index profile_sessions_profile_idx on public.profile_sessions (profile_id);

create table public.device_codes (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  code_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  used_by_auth_uid uuid
);

create table public.code_attempts (
  id bigint generated always as identity primary key,
  device_key text not null,
  ip_hash text,
  kind text not null check (kind in ('invite', 'device', 'recovery')),
  success boolean not null,
  attempted_at timestamptz not null default now()
);
create index code_attempts_device_idx on public.code_attempts (device_key, attempted_at desc);
create index code_attempts_ip_idx on public.code_attempts (ip_hash, attempted_at desc);

-- ---------------------------------------------------------------------------
-- Group zone
-- ---------------------------------------------------------------------------

-- Minutes from the week start to a (ISO day, time) point, in the group's local clock.
create function private.schedule_offset(p_dow smallint, p_time time, p_start_dow smallint, p_start_time time)
returns integer
language sql
immutable
set search_path = ''
as $$
  select ((p_dow - p_start_dow + 7) % 7) * 1440
       + (extract(epoch from p_time) / 60)::int
       - (extract(epoch from p_start_time) / 60)::int;
$$;

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 40),
  tagline text check (char_length(tagline) <= 80),
  cover_path text,
  cover_backdrop_path text,
  timezone text not null default 'Asia/Kolkata',
  visibility text not null default 'private' check (visibility in ('private', 'public')),
  invite_token text not null unique
    default translate(encode(extensions.gen_random_bytes(9), 'base64'), '+/=', 'xy'),
  size_preset text not null default 'small' check (size_preset in ('small', 'medium', 'large')),
  pick_mode text not null default 'everyone' check (pick_mode in ('everyone', 'rotation', 'nominate')),
  vote_mode text not null default 'ranked' check (vote_mode in ('ranked', 'stars')),
  reveal_rule text not null default 'all_or_deadline' check (reveal_rule in ('all_or_deadline', 'share_or_deadline')),
  member_invites boolean not null default false,
  code_expiry_hours integer not null default 48 check (code_expiry_hours in (24, 48, 168)),
  member_cap integer check (member_cap is null or member_cap between 3 and 1000),
  allow_rewatches boolean not null default false,
  paused boolean not null default false,
  -- Weekly schedule in the group's timezone, ISO weekday 1 = Monday ... 7 = Sunday (PRD 7.4).
  week_start_dow smallint not null default 1 check (week_start_dow between 1 and 7),
  week_start_time time not null default '00:00',
  picks_close_dow smallint not null default 2 check (picks_close_dow between 1 and 7),
  picks_close_time time not null default '21:00',
  vote_close_dow smallint not null default 3 check (vote_close_dow between 1 and 7),
  vote_close_time time not null default '21:00',
  reveal_dow smallint not null default 7 check (reveal_dow between 1 and 7),
  reveal_time time not null default '21:00',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint schedule_in_order check (
    0 < private.schedule_offset(picks_close_dow, picks_close_time, week_start_dow, week_start_time)
    and private.schedule_offset(picks_close_dow, picks_close_time, week_start_dow, week_start_time)
      < private.schedule_offset(vote_close_dow, vote_close_time, week_start_dow, week_start_time)
    and private.schedule_offset(vote_close_dow, vote_close_time, week_start_dow, week_start_time)
      < private.schedule_offset(reveal_dow, reveal_time, week_start_dow, week_start_time)
    and private.schedule_offset(reveal_dow, reveal_time, week_start_dow, week_start_time) <= 7 * 1440
  )
);

create table public.memberships (
  group_id uuid not null references public.groups (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  status text not null default 'active' check (status in ('active', 'left', 'removed')),
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  invited_by uuid references public.profiles (id) on delete set null,
  invite_id uuid,
  last_pick_turn_at timestamptz,
  primary key (group_id, profile_id)
);
create index memberships_profile_idx on public.memberships (profile_id) where status = 'active';
create unique index memberships_one_owner on public.memberships (group_id) where role = 'owner' and status = 'active';

create table public.blocks (
  group_id uuid not null references public.groups (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  blocked_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (group_id, profile_id)
);

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  code text not null check (code ~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ2-9]{6}$'),
  made_for text not null check (char_length(btrim(made_for)) between 1 and 40),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  status text not null default 'waiting' check (status in ('waiting', 'used', 'revoked')),
  used_by uuid references public.profiles (id) on delete set null,
  used_at timestamptz,
  unique (group_id, code)
);
create index invites_group_idx on public.invites (group_id, created_at desc);

create table public.recovery_codes (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  code_hash text not null unique,
  issued_by uuid references public.profiles (id) on delete set null,
  needs_approval boolean not null default false,
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  used_by_auth_uid uuid
);
create index recovery_codes_group_idx on public.recovery_codes (group_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Helper functions (security definer, so policies never recurse)
-- ---------------------------------------------------------------------------

create function private.current_profile_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select ps.profile_id
  from public.profile_sessions ps
  join public.profiles p on p.id = ps.profile_id and p.deleted_at is null
  where ps.auth_uid = auth.uid();
$$;

create function private.is_member(p_group uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    join public.groups g on g.id = m.group_id and g.deleted_at is null
    where m.group_id = p_group
      and m.profile_id = private.current_profile_id()
      and m.status = 'active'
  );
$$;

create function private.is_admin(p_group uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    join public.groups g on g.id = m.group_id and g.deleted_at is null
    where m.group_id = p_group
      and m.profile_id = private.current_profile_id()
      and m.status = 'active'
      and m.role in ('owner', 'admin')
  );
$$;

create function private.is_owner(p_group uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    join public.groups g on g.id = m.group_id and g.deleted_at is null
    where m.group_id = p_group
      and m.profile_id = private.current_profile_id()
      and m.status = 'active'
      and m.role = 'owner'
  );
$$;

-- True when the current person and p_profile are both active in at least one group.
create function private.shares_group(p_profile uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships mine
    join public.memberships theirs on theirs.group_id = mine.group_id
    join public.groups g on g.id = mine.group_id and g.deleted_at is null
    where mine.profile_id = private.current_profile_id()
      and mine.status = 'active'
      and theirs.profile_id = p_profile
  );
$$;

create function private.random_code(p_len integer)
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea := extensions.gen_random_bytes(p_len);
  result text := '';
begin
  for i in 0 .. p_len - 1 loop
    -- 256 is a multiple of 32, so modulo keeps the distribution uniform.
    result := result || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
  end loop;
  return result;
end;
$$;

create function private.hash_code(p_code text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(extensions.digest(upper(btrim(p_code)), 'sha256'), 'hex');
$$;

grant execute on all functions in schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Guards
-- ---------------------------------------------------------------------------

-- Fields that change only through dedicated functions, never a plain update.
create function private.groups_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'Unknown timezone %', new.timezone using errcode = '22023';
  end if;
  if tg_op = 'UPDATE' and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    if new.visibility is distinct from old.visibility
       or new.invite_token is distinct from old.invite_token
       or new.created_by is distinct from old.created_by
       or new.created_at is distinct from old.created_at
       or new.deleted_at is distinct from old.deleted_at then
      raise exception 'This field cannot be changed here' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger groups_guard before insert or update on public.groups
for each row execute function private.groups_guard();

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.profile_sessions enable row level security;
alter table public.device_codes enable row level security;
alter table public.code_attempts enable row level security;
alter table public.groups enable row level security;
alter table public.memberships enable row level security;
alter table public.blocks enable row level security;
alter table public.invites enable row level security;
alter table public.recovery_codes enable row level security;

-- profiles: yourself, or anyone you share an active group with.
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select private.current_profile_id()) or private.shares_group(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select private.current_profile_id()))
  with check (id = (select private.current_profile_id()));

-- profile_sessions: your own devices.
create policy profile_sessions_select on public.profile_sessions for select to authenticated
  using (profile_id = (select private.current_profile_id()));
create policy profile_sessions_delete on public.profile_sessions for delete to authenticated
  using (profile_id = (select private.current_profile_id()) and auth_uid <> auth.uid());

-- device_codes, code_attempts: no client access at all (no policies).

-- groups: members read; admins and owner update settings.
create policy groups_select on public.groups for select to authenticated
  using (private.is_member(id));
create policy groups_update on public.groups for update to authenticated
  using (private.is_admin(id))
  with check (private.is_admin(id));

-- memberships: every member sees the group's member list (all statuses, for "left the group").
create policy memberships_select on public.memberships for select to authenticated
  using (private.is_member(group_id));

-- blocks and recovery codes: admins only.
create policy blocks_select on public.blocks for select to authenticated
  using (private.is_admin(group_id));
create policy recovery_codes_select on public.recovery_codes for select to authenticated
  using (private.is_admin(group_id));

-- invites: admins see all codes; a member sees the codes they made.
create policy invites_select on public.invites for select to authenticated
  using (
    private.is_admin(group_id)
    or (created_by = (select private.current_profile_id()) and private.is_member(group_id))
  );

-- Column-level limits on what a client may update directly.
revoke update on public.profiles from anon, authenticated;
grant update (display_name, avatar_path, avatar_preset, country, top_title_ids) on public.profiles to authenticated;
revoke update on public.groups from anon, authenticated;
grant update (
  name, tagline, cover_path, cover_backdrop_path, timezone, size_preset, pick_mode, vote_mode,
  reveal_rule, member_invites, code_expiry_hours, member_cap, allow_rewatches, paused,
  week_start_dow, week_start_time, picks_close_dow, picks_close_time, vote_close_dow,
  vote_close_time, reveal_dow, reveal_time
) on public.groups to authenticated;
revoke insert, update, delete on public.memberships, public.blocks, public.invites,
  public.recovery_codes, public.device_codes, public.code_attempts from anon, authenticated;
revoke insert, delete on public.profiles, public.groups from anon, authenticated;
revoke insert, update on public.profile_sessions from anon, authenticated;
revoke all on public.profiles, public.profile_sessions, public.groups, public.memberships,
  public.blocks, public.invites, public.recovery_codes, public.device_codes,
  public.code_attempts from anon;
-- ===== supabase/migrations/20261204000200_phase1_functions.sql =====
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
-- ===== supabase/migrations/20261204000300_storage.sql =====
-- Avatars and group covers: public read under random paths (DECISIONS D24).
-- Writes only into a folder named after the uploader's own auth uid.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 5 * 1024 * 1024, array['image/jpeg', 'image/png', 'image/webp']),
  ('group-covers', 'group-covers', true, 10 * 1024 * 1024, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "own folder insert" on storage.objects for insert to authenticated
  with check (
    bucket_id in ('avatars', 'group-covers')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "own folder update" on storage.objects for update to authenticated
  using (
    bucket_id in ('avatars', 'group-covers')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "own folder delete" on storage.objects for delete to authenticated
  using (
    bucket_id in ('avatars', 'group-covers')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
-- ===== supabase/migrations/20261204000400_films.sql =====
-- Phase 2: films. The catalogue (titles) is shared and not private; everything a group does
-- with a film (its copy of the book, the Wishlist, Me too, activity) carries group_id.
-- PRD 7.6, 7.7, 8.18, 14 (covers and logos).

-- ---------------------------------------------------------------------------
-- Catalogue
-- ---------------------------------------------------------------------------

create table public.titles (
  id uuid primary key default gen_random_uuid(),
  tmdb_id integer,
  media_type text not null default 'movie' check (media_type in ('movie', 'tv')),
  title text not null check (char_length(title) between 1 and 300),
  original_title text,
  year smallint check (year between 1870 and 2200),
  runtime smallint check (runtime between 0 and 2000),
  director text,
  genres text[] not null default '{}',
  overview text,
  -- TMDB image paths only ("/abc.jpg"); images themselves are never copied (8.18).
  poster_path text check (poster_path ~ '^/[A-Za-z0-9_-]+\.(jpg|png|svg)$'),
  backdrop_path text check (backdrop_path ~ '^/[A-Za-z0-9_-]+\.(jpg|png|svg)$'),
  logo_path text check (logo_path ~ '^/[A-Za-z0-9_-]+\.(jpg|png|svg)$'),
  -- A poster without the title printed on it: the default cover under the title logo (D40).
  textless_poster_path text check (textless_poster_path ~ '^/[A-Za-z0-9_-]+\.(jpg|png|svg)$'),
  tmdb_rating numeric(3, 1),
  certification_by_country jsonb not null default '{}',
  -- Streaming services by country, for the Wishlist filter: {"IN": [{"id": 8, "name": "Netflix"}]}.
  streaming_by_country jsonb not null default '{}',
  added_by_hand boolean not null default false,
  hand_poster_path text,
  tmdb_synced_at timestamptz,
  created_at timestamptz not null default now(),
  unique (tmdb_id, media_type)
);

-- ---------------------------------------------------------------------------
-- A group's copy of a film (the book)
-- ---------------------------------------------------------------------------

create table public.group_titles (
  group_id uuid not null references public.groups (id) on delete cascade,
  title_id uuid not null references public.titles (id) on delete cascade,
  recommended_by uuid references public.profiles (id) on delete set null,
  cover_source text not null default 'tmdb_poster' check (cover_source in ('tmdb_poster', 'tmdb_backdrop', 'upload')),
  -- null means the film's main image of that kind
  cover_path text check (cover_path ~ '^/[A-Za-z0-9_-]+\.(jpg|png|svg)$' or cover_source = 'upload'),
  logo_source text not null default 'tmdb_logo' check (logo_source in ('tmdb_logo', 'house', 'none')),
  logo_path text check (logo_path ~ '^/[A-Za-z0-9_-]+\.(jpg|png|svg)$'),
  house_style smallint not null default 1 check (house_style between 1 and 4),
  logo_position text not null default 'bottom' check (logo_position in ('top', 'centre', 'bottom')),
  logo_tone text not null default 'auto' check (logo_tone in ('auto', 'light', 'dark')),
  spine_color text check (spine_color ~ '^#[0-9a-f]{6}$'),
  changed_by uuid references public.profiles (id) on delete set null,
  changed_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (group_id, title_id)
);

create index group_titles_title on public.group_titles (title_id);

-- ---------------------------------------------------------------------------
-- Wishlist and Me too
-- ---------------------------------------------------------------------------

create table public.wishlist_items (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  title_id uuid not null references public.titles (id),
  added_by uuid references public.profiles (id) on delete set null,
  pitch text check (char_length(pitch) <= 140),
  lost_votes integer not null default 0,
  last_lost_at timestamptz,
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_by uuid references public.profiles (id) on delete set null,
  foreign key (group_id, title_id) references public.group_titles (group_id, title_id)
);

create unique index wishlist_items_active on public.wishlist_items (group_id, title_id) where removed_at is null;
create index wishlist_items_group on public.wishlist_items (group_id, created_at desc);

create table public.me_toos (
  wishlist_item_id uuid not null references public.wishlist_items (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (wishlist_item_id, profile_id)
);

create index me_toos_group on public.me_toos (group_id);

-- ---------------------------------------------------------------------------
-- Activity: what the group sees happen. Never logs sealed data.
-- ---------------------------------------------------------------------------

create table public.activity (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  kind text not null check (kind in ('wishlist_add')),
  payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create index activity_group on public.activity (group_id, created_at desc);

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.titles enable row level security;
alter table public.group_titles enable row level security;
alter table public.wishlist_items enable row level security;
alter table public.me_toos enable row level security;
alter table public.activity enable row level security;

-- The catalogue is public film data; only the server (service role) writes it.
create policy titles_select on public.titles for select to authenticated using (true);
create policy group_titles_select on public.group_titles for select to authenticated using (private.is_member(group_id));
create policy wishlist_items_select on public.wishlist_items for select to authenticated using (private.is_member(group_id));
create policy me_toos_select on public.me_toos for select to authenticated using (private.is_member(group_id));
create policy activity_select on public.activity for select to authenticated using (private.is_member(group_id));

revoke all on public.titles, public.group_titles, public.wishlist_items, public.me_toos, public.activity from anon;
revoke insert, update, delete on public.titles, public.group_titles, public.wishlist_items, public.me_toos, public.activity
  from authenticated;
grant select on public.titles, public.group_titles, public.wishlist_items, public.me_toos, public.activity to authenticated;

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------

-- Add a film to the group's Wishlist (7.7 step 3). A film already on it is not added twice:
-- the caller gets "duplicate" with who added it, and the screen offers Me too instead.
create function public.add_to_wishlist(
  p_group uuid,
  p_title uuid,
  p_pitch text default null,
  p_spine_color text default null,
  p_logo_tone text default 'auto'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
  v_existing public.wishlist_items;
  v_item uuid;
  v_pitch text := nullif(btrim(coalesce(p_pitch, '')), '');
begin
  if not private.is_member(p_group) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  if not exists (select 1 from public.titles where id = p_title) then
    raise exception 'no_such_title' using errcode = '22023';
  end if;
  if char_length(v_pitch) > 140 then
    raise exception 'pitch_too_long' using errcode = '22023';
  end if;
  if p_spine_color is not null and p_spine_color !~ '^#[0-9a-f]{6}$' then
    p_spine_color := null;
  end if;

  select * into v_existing from public.wishlist_items
  where group_id = p_group and title_id = p_title and removed_at is null;
  if found then
    return jsonb_build_object(
      'status', 'duplicate',
      'item_id', v_existing.id,
      'added_by', (select display_name from public.profiles where id = v_existing.added_by)
    );
  end if;

  if p_logo_tone not in ('auto', 'light', 'dark') then
    p_logo_tone := 'auto';
  end if;

  insert into public.group_titles (group_id, title_id, recommended_by, spine_color, logo_tone)
  values (p_group, p_title, v_me, p_spine_color, p_logo_tone)
  on conflict (group_id, title_id) do update
    set spine_color = coalesce(public.group_titles.spine_color, excluded.spine_color);

  insert into public.wishlist_items (group_id, title_id, added_by, pitch)
  values (p_group, p_title, v_me, v_pitch)
  returning id into v_item;

  insert into public.activity (group_id, actor_id, kind, payload)
  values (p_group, v_me, 'wishlist_add', jsonb_build_object('item_id', v_item, 'title_id', p_title, 'pitch', v_pitch));

  return jsonb_build_object('status', 'ok', 'item_id', v_item);
end;
$$;

-- Remove from the Wishlist: the person who added it, or an admin. Also the 5-second Undo.
create function public.remove_wishlist_item(p_item uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
  v_item public.wishlist_items;
begin
  select * into v_item from public.wishlist_items where id = p_item and removed_at is null;
  if not found or not private.is_member(v_item.group_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_item.added_by is distinct from v_me and not private.is_admin(v_item.group_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.wishlist_items set removed_at = now(), removed_by = v_me where id = p_item;
  -- The "added" line goes too, so the feed never points at something that is not there.
  delete from public.activity where group_id = v_item.group_id and kind = 'wishlist_add' and payload ->> 'item_id' = p_item::text;
end;
$$;

-- Me too on someone else's Wishlist item (7.6). Idempotent both ways.
create function public.set_me_too(p_item uuid, p_on boolean)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
  v_item public.wishlist_items;
begin
  select * into v_item from public.wishlist_items where id = p_item and removed_at is null;
  if not found or not private.is_member(v_item.group_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_item.added_by = v_me then
    raise exception 'own_item' using errcode = '22023';
  end if;
  if p_on then
    insert into public.me_toos (wishlist_item_id, profile_id, group_id)
    values (p_item, v_me, v_item.group_id)
    on conflict do nothing;
  else
    delete from public.me_toos where wishlist_item_id = p_item and profile_id = v_me;
  end if;
  return (select count(*)::int from public.me_toos where wishlist_item_id = p_item);
end;
$$;

-- Change this group's cover and logo for a film (14, Covers and logos). Only the member who
-- recommended it and admins. Calling it with the defaults is "Use the original".
create function public.set_cover(
  p_group uuid,
  p_title uuid,
  p_cover_source text default 'tmdb_poster',
  p_cover_path text default null,
  p_logo_source text default 'tmdb_logo',
  p_logo_path text default null,
  p_house_style smallint default 1,
  p_logo_position text default 'bottom',
  p_logo_tone text default 'auto',
  p_spine_color text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
  v_row public.group_titles;
  v_reset boolean;
begin
  select * into v_row from public.group_titles where group_id = p_group and title_id = p_title;
  if not found or not private.is_member(p_group) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_row.recommended_by is distinct from v_me and not private.is_admin(p_group) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_cover_source = 'upload' then
    -- Custom uploads arrive in Phase 5.
    raise exception 'uploads_not_yet' using errcode = '22023';
  end if;
  if p_spine_color is not null and p_spine_color !~ '^#[0-9a-f]{6}$' then
    p_spine_color := null;
  end if;
  v_reset := p_cover_source = 'tmdb_poster' and p_cover_path is null and p_logo_source = 'tmdb_logo'
    and p_logo_path is null and p_house_style = 1 and p_logo_position = 'bottom' and p_logo_tone = 'auto';

  update public.group_titles set
    cover_source = p_cover_source,
    cover_path = p_cover_path,
    logo_source = p_logo_source,
    logo_path = p_logo_path,
    house_style = p_house_style,
    logo_position = p_logo_position,
    logo_tone = p_logo_tone,
    spine_color = coalesce(p_spine_color, spine_color),
    changed_by = case when v_reset then null else v_me end,
    changed_at = case when v_reset then null else now() end
  where group_id = p_group and title_id = p_title;
end;
$$;

revoke execute on function public.add_to_wishlist(uuid, uuid, text, text, text) from public, anon;
revoke execute on function public.remove_wishlist_item(uuid) from public, anon;
revoke execute on function public.set_me_too(uuid, boolean) from public, anon;
revoke execute on function public.set_cover(uuid, uuid, text, text, text, text, smallint, text, text, text) from public, anon;
grant execute on function public.add_to_wishlist(uuid, uuid, text, text, text) to authenticated;
grant execute on function public.remove_wishlist_item(uuid) to authenticated;
grant execute on function public.set_me_too(uuid, boolean) to authenticated;
grant execute on function public.set_cover(uuid, uuid, text, text, text, text, smallint, text, text, text) to authenticated;
-- ===== supabase/migrations/20261204000500_weekly_loop.sql =====
-- Phase 3: the weekly loop. Picks, sealed shortlist, voting and tiebreaks, watching, sealed
-- ratings, the reveal, call-outs and changed my mind (PRD 6, 8.3 to 8.8, 8.11, 8.12, 8.19).
-- Sealed things are sealed by RLS here, not by the app. Every phase change runs in
-- private.tick(now), scheduled every minute by pg_cron; each step checks the week's status
-- first, so running it again does nothing.

create extension if not exists pg_cron;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.weeks (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  number integer not null check (number > 0),
  status text not null default 'picks'
    check (status in ('picks', 'voting', 'watching', 'revealed', 'skipped')),
  -- Settings as they were when the week started: changes apply from the next week (PRD 7.17).
  size_preset text not null,
  pick_mode text not null,
  vote_mode text not null,
  reveal_rule text not null,
  scheduled_start timestamptz not null,
  week_start_at timestamptz not null,
  picks_close_at timestamptz not null,
  vote_close_at timestamptz not null,
  reveal_at timestamptz not null,
  picks_extended boolean not null default false,
  reveal_extended boolean not null default false,
  shortlist_revealed_at timestamptz,
  vote_closed_at timestamptz,
  revealed_at timestamptz,
  ended_at timestamptz,
  winner_pick_id uuid,
  winner_title_id uuid references public.titles (id),
  winner_method text check (winner_method in ('vote', 'only_pick', 'admin')),
  tiebreak jsonb,
  skip_reason text check (skip_reason in ('no_picks', 'nobody_rated', 'admin')),
  created_at timestamptz not null default now(),
  unique (group_id, number),
  check (week_start_at < picks_close_at and picks_close_at < vote_close_at and vote_close_at < reveal_at)
);
create index weeks_open_idx on public.weeks (status) where status in ('picks', 'voting', 'watching');
create index weeks_title_idx on public.weeks (winner_title_id);

create table public.week_members (
  week_id uuid not null references public.weeks (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  expected_picker boolean not null default false,
  can_vote boolean not null default false,
  counts_for_reveal boolean not null default false,
  rating_skipped_at timestamptz,
  primary key (week_id, profile_id)
);

create table public.picks (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  week_id uuid not null references public.weeks (id) on delete cascade,
  profile_id uuid references public.profiles (id) on delete set null,
  title_id uuid not null references public.titles (id),
  pitch text check (char_length(pitch) <= 140),
  source text not null check (source in ('wishlist', 'search', 'fill')),
  -- The cover colour the picker's screen measured, kept for the book made when picks close.
  spine_color text check (spine_color ~ '^#[0-9a-f]{6}$'),
  shortlisted boolean not null default true,
  also_picked_by uuid[] not null default '{}',
  created_at timestamptz not null default clock_timestamp()
);
create unique index picks_one_per_person on public.picks (week_id, profile_id) where profile_id is not null;
create index picks_week_idx on public.picks (week_id);
alter table public.weeks
  add constraint weeks_winner_pick_fk foreign key (winner_pick_id) references public.picks (id) on delete set null;

create table public.pick_upvotes (
  pick_id uuid not null references public.picks (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  primary key (pick_id, profile_id)
);

create table public.votes (
  week_id uuid not null references public.weeks (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  pick_id uuid not null references public.picks (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  rank smallint check (rank > 0),
  stars smallint check (stars between 1 and 3),
  created_at timestamptz not null default now(),
  primary key (week_id, profile_id, pick_id),
  check ((rank is null) <> (stars is null))
);

-- Person zone: watching and the star score belong to the person, not the group (PRD 10).
create table public.watch_log (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  title_id uuid not null references public.titles (id),
  watched_at timestamptz not null default now(),
  via_group_id uuid references public.groups (id) on delete set null,
  primary key (profile_id, title_id)
);

create table public.ratings (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  title_id uuid not null references public.titles (id),
  score numeric(2, 1) not null check (score between 0.5 and 5 and score * 2 = trunc(score * 2)),
  updated_at timestamptz not null default now(),
  primary key (profile_id, title_id)
);

create table public.rating_versions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  title_id uuid not null references public.titles (id),
  score numeric(2, 1) not null,
  created_at timestamptz not null default now()
);
create index rating_versions_idx on public.rating_versions (profile_id, title_id, created_at);

-- Group zone: the review and craft ratings are per group and week (PRD 10, cross-group rules).
create table public.reviews (
  week_id uuid not null references public.weeks (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  title_id uuid not null references public.titles (id),
  body text check (char_length(body) <= 5000),
  craft_direction smallint check (craft_direction between 1 and 5),
  craft_writing smallint check (craft_writing between 1 and 5),
  craft_cinematography smallint check (craft_cinematography between 1 and 5),
  craft_music smallint check (craft_music between 1 and 5),
  craft_editing smallint check (craft_editing between 1 and 5),
  craft_performances smallint check (craft_performances between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (week_id, profile_id)
);

-- The reveal record: the score each member had sealed when the group revealed (PRD 8.12).
create table public.reveal_entries (
  week_id uuid not null references public.weeks (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  title_id uuid not null references public.titles (id),
  sealed_score numeric(2, 1) not null,
  late boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (week_id, profile_id)
);

create table public.callouts (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  week_id uuid not null references public.weeks (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  score numeric(2, 1) not null,
  others_average numeric(3, 2) not null,
  dismissed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (week_id, profile_id)
);

create table public.mind_changes (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  week_id uuid not null references public.weeks (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  from_score numeric(2, 1) not null,
  to_score numeric(2, 1) not null,
  created_at timestamptz not null default now()
);
create index mind_changes_week_idx on public.mind_changes (week_id, created_at);

alter table public.activity drop constraint activity_kind_check;
alter table public.activity add constraint activity_kind_check
  check (kind in ('wishlist_add', 'week_winner', 'week_revealed'));

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create function private.has_watched(p_title uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.watch_log
    where profile_id = private.current_profile_id() and title_id = p_title
  );
$$;

-- Verdict gate: a member who has watched the film, once the group has revealed (PRD 8.6, 8.7).
create function private.verdict_open(p_week uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.weeks w
    where w.id = p_week
      and w.status = 'revealed'
      and private.is_member(w.group_id)
      and private.has_watched(w.winner_title_id)
  );
$$;

-- Picks are sealed until the shortlist reveal, except Large groups' nominations (PRD 8.4).
create function private.picks_open(p_week uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.weeks w
    where w.id = p_week
      and private.is_member(w.group_id)
      and (w.shortlist_revealed_at is not null or w.pick_mode = 'nominate')
  );
$$;

create function private.votes_open(p_week uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.weeks w
    where w.id = p_week and private.is_member(w.group_id) and w.vote_closed_at is not null
  );
$$;

-- A member's star score is visible to a co-member only through a revealed week of a shared
-- group in which the owner took part, and only once the viewer has watched it.
create function private.rating_visible(p_owner uuid, p_title uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.reveal_entries re
    join public.weeks w on w.id = re.week_id
    where re.profile_id = p_owner
      and re.title_id = p_title
      and w.status = 'revealed'
      and private.is_member(w.group_id)
      and private.has_watched(p_title)
  );
$$;

-- Watch progress is shown to co-members only for films a shared group has picked.
create function private.watch_visible(p_owner uuid, p_title uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.weeks w
    join public.memberships m on m.group_id = w.group_id and m.profile_id = p_owner and m.status = 'active'
    where w.winner_title_id = p_title and private.is_member(w.group_id)
  );
$$;

grant execute on all functions in schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

alter table public.weeks enable row level security;
alter table public.week_members enable row level security;
alter table public.picks enable row level security;
alter table public.pick_upvotes enable row level security;
alter table public.votes enable row level security;
alter table public.watch_log enable row level security;
alter table public.ratings enable row level security;
alter table public.rating_versions enable row level security;
alter table public.reviews enable row level security;
alter table public.reveal_entries enable row level security;
alter table public.callouts enable row level security;
alter table public.mind_changes enable row level security;

create policy weeks_select on public.weeks for select to authenticated using (private.is_member(group_id));
create policy week_members_select on public.week_members for select to authenticated using (private.is_member(group_id));
create policy picks_select on public.picks for select to authenticated
  using (private.is_member(group_id) and (profile_id = private.current_profile_id() or private.picks_open(week_id)));
create policy pick_upvotes_select on public.pick_upvotes for select to authenticated using (private.is_member(group_id));
create policy votes_select on public.votes for select to authenticated
  using (private.is_member(group_id) and (profile_id = private.current_profile_id() or private.votes_open(week_id)));
create policy watch_log_select on public.watch_log for select to authenticated
  using (profile_id = private.current_profile_id() or private.watch_visible(profile_id, title_id));
create policy ratings_select on public.ratings for select to authenticated
  using (profile_id = private.current_profile_id() or private.rating_visible(profile_id, title_id));
create policy rating_versions_select on public.rating_versions for select to authenticated
  using (profile_id = private.current_profile_id());
create policy reviews_select on public.reviews for select to authenticated
  using (profile_id = private.current_profile_id() or private.verdict_open(week_id));
create policy reveal_entries_select on public.reveal_entries for select to authenticated
  using (private.verdict_open(week_id));
create policy callouts_select on public.callouts for select to authenticated
  using (private.verdict_open(week_id));
create policy mind_changes_select on public.mind_changes for select to authenticated
  using (private.verdict_open(week_id));

revoke insert, update, delete on public.weeks, public.week_members, public.picks, public.pick_upvotes,
  public.votes, public.watch_log, public.ratings, public.rating_versions, public.reviews,
  public.reveal_entries, public.callouts, public.mind_changes from anon, authenticated;
revoke all on public.weeks, public.week_members, public.picks, public.pick_upvotes, public.votes,
  public.watch_log, public.ratings, public.rating_versions, public.reviews, public.reveal_entries,
  public.callouts, public.mind_changes from anon;
grant select on public.weeks, public.week_members, public.picks, public.pick_upvotes, public.votes,
  public.watch_log, public.ratings, public.rating_versions, public.reviews, public.reveal_entries,
  public.callouts, public.mind_changes to authenticated;

-- ---------------------------------------------------------------------------
-- Pure rules (tested directly)
-- ---------------------------------------------------------------------------

-- The winner among candidates (PRD 8.5, 8.19). Each candidate is
-- {pick_id, points, t1, me_too, waited, draw}; higher wins for the first four, lowest draw
-- wins the final, visible draw. t1 is first places (ranked) or members giving stars (stars).
-- waited is seconds since the recommender's last win: a large number for never, -1 for a fill.
create function private.choose_winner(p_candidates jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_set jsonb := p_candidates;
  v_tied jsonb;
  v_key text;
  v_max numeric;
  v_winner jsonb;
begin
  if p_candidates is null or jsonb_array_length(p_candidates) = 0 then
    return null;
  end if;
  foreach v_key in array array['points', 't1', 'me_too', 'waited'] loop
    select max((c ->> v_key)::numeric) into v_max from jsonb_array_elements(v_set) c;
    select jsonb_agg(c) into v_set from jsonb_array_elements(v_set) c where (c ->> v_key)::numeric = v_max;
    if v_tied is null then
      v_tied := v_set;
    end if;
    if jsonb_array_length(v_set) = 1 then
      return jsonb_build_object(
        'winner', v_set -> 0 ->> 'pick_id',
        'decided_by', v_key,
        'tied', (select jsonb_agg(c ->> 'pick_id') from jsonb_array_elements(v_tied) c),
        'candidates', p_candidates
      );
    end if;
  end loop;
  select c into v_winner from jsonb_array_elements(v_set) c order by c ->> 'draw' limit 1;
  return jsonb_build_object(
    'winner', v_winner ->> 'pick_id',
    'decided_by', 'draw',
    'tied', (select jsonb_agg(c ->> 'pick_id') from jsonb_array_elements(v_tied) c),
    'candidates', p_candidates
  );
end;
$$;

-- Call-outs (PRD 8.11): a score 1.5 or more from the average of everyone else. Medium and
-- Large groups call out only the 3 furthest. p_scores is [{profile_id, score}].
create function private.outliers(p_scores jsonb, p_size_preset text)
returns table (profile_id uuid, score numeric, others_average numeric)
language sql
immutable
set search_path = ''
as $$
  with s as (
    select (e ->> 'profile_id')::uuid as profile_id, (e ->> 'score')::numeric as score
    from jsonb_array_elements(p_scores) e
  ),
  tot as (select sum(score) as total, count(*) as n from s),
  g as (
    select s.profile_id, s.score, (tot.total - s.score) / (tot.n - 1) as others
    from s, tot
    where tot.n >= 2
  ),
  hits as (
    select g.*, abs(g.score - g.others) as gap,
           row_number() over (order by abs(g.score - g.others) desc, g.profile_id) as rn
    from g
    where abs(g.score - g.others) >= 1.5
  )
  select h.profile_id, h.score, round(h.others, 2)
  from hits h
  where p_size_preset = 'small' or h.rn <= 3;
$$;

-- The latest local week start at or before p_at, in the group's clock.
create function private.local_week_start(p_tz text, p_dow smallint, p_time time, p_at timestamptz)
returns timestamp
language plpgsql
stable
set search_path = ''
as $$
declare
  v_local timestamp := p_at at time zone p_tz;
  v_day date := v_local::date;
  v_start timestamp;
begin
  v_start := (v_day - ((extract(isodow from v_day)::int - p_dow + 7) % 7)) + p_time;
  if v_start > v_local then
    v_start := v_start - interval '7 days';
  end if;
  return v_start;
end;
$$;

-- A deadline: local start plus the schedule offset, read in the group's timezone, so a
-- daylight-saving change keeps the local clock time (PRD 8.19).
create function private.local_deadline(p_tz text, p_local_start timestamp, p_minutes integer)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select (p_local_start + make_interval(mins => p_minutes)) at time zone p_tz;
$$;

-- True when the group has already had this film as a winner (picks and the Wishlist badge).
create function private.group_watched(p_group uuid, p_title uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.weeks
    where group_id = p_group and winner_title_id = p_title and status in ('watching', 'revealed')
  );
$$;

-- ---------------------------------------------------------------------------
-- The phase engine
-- ---------------------------------------------------------------------------

-- Start the next week when it is due. The first week starts on the first week-start day after
-- the group was made. A new week only starts once the last one is revealed or skipped; if that
-- ran late, every deadline of the new week moves by the same amount (extensions cascade).
create function private.ensure_week(p_group uuid, p_now timestamptz default now())
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  g public.groups;
  v_prev public.weeks;
  v_base timestamp;
  v_base_at timestamptz;
  v_shift interval;
  v_week uuid;
  v_off_picks integer;
  v_off_vote integer;
  v_off_reveal integer;
begin
  select * into g from public.groups where id = p_group for update;
  if not found or g.deleted_at is not null or g.paused then
    return null;
  end if;
  select * into v_prev from public.weeks where group_id = p_group order by number desc limit 1;
  if found and v_prev.status not in ('revealed', 'skipped') then
    return null;
  end if;

  v_base := private.local_week_start(g.timezone, g.week_start_dow, g.week_start_time, p_now);
  v_base_at := v_base at time zone g.timezone;
  if v_base_at < g.created_at then
    return null;
  end if;
  if v_prev.id is not null and v_base_at <= v_prev.scheduled_start then
    return null;
  end if;
  v_shift := greatest(interval '0', coalesce(v_prev.ended_at, v_base_at) - v_base_at);

  v_off_picks := private.schedule_offset(g.picks_close_dow, g.picks_close_time, g.week_start_dow, g.week_start_time);
  v_off_vote := private.schedule_offset(g.vote_close_dow, g.vote_close_time, g.week_start_dow, g.week_start_time);
  v_off_reveal := private.schedule_offset(g.reveal_dow, g.reveal_time, g.week_start_dow, g.week_start_time);

  insert into public.weeks (
    group_id, number, size_preset, pick_mode, vote_mode, reveal_rule,
    scheduled_start, week_start_at, picks_close_at, vote_close_at, reveal_at
  ) values (
    p_group, coalesce(v_prev.number, 0) + 1, g.size_preset, g.pick_mode, g.vote_mode, g.reveal_rule,
    v_base_at, v_base_at + v_shift,
    private.local_deadline(g.timezone, v_base, v_off_picks) + v_shift,
    private.local_deadline(g.timezone, v_base, v_off_vote) + v_shift,
    private.local_deadline(g.timezone, v_base, v_off_reveal) + v_shift
  ) returning id into v_week;

  insert into public.week_members (week_id, profile_id, group_id, expected_picker)
  select v_week, m.profile_id, p_group, g.pick_mode = 'everyone'
  from public.memberships m
  where m.group_id = p_group and m.status = 'active';

  if g.pick_mode = 'rotation' then
    -- Four pickers a week: whoever has waited longest for a turn, then the longest-serving.
    with turn as (
      select m.profile_id
      from public.memberships m
      where m.group_id = p_group and m.status = 'active'
      order by m.last_pick_turn_at nulls first, m.joined_at, m.profile_id
      limit 4
    )
    update public.week_members wm set expected_picker = true
    from turn where wm.week_id = v_week and wm.profile_id = turn.profile_id;
    update public.memberships m set last_pick_turn_at = p_now
    from public.week_members wm
    where wm.week_id = v_week and wm.expected_picker and m.group_id = p_group and m.profile_id = wm.profile_id;
  end if;
  return v_week;
end;
$$;

-- Put a film back on the Wishlist (or keep it there), optionally counting a lost vote.
create function private.return_to_wishlist(p_group uuid, p_title uuid, p_by uuid, p_pitch text, p_lost boolean, p_now timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.wishlist_items
  set lost_votes = lost_votes + case when p_lost then 1 else 0 end,
      last_lost_at = case when p_lost then p_now else last_lost_at end
  where group_id = p_group and title_id = p_title and removed_at is null;
  if not found then
    insert into public.wishlist_items (group_id, title_id, added_by, pitch, lost_votes, last_lost_at)
    values (p_group, p_title, p_by, p_pitch, case when p_lost then 1 else 0 end, case when p_lost then p_now end);
  end if;
end;
$$;

-- The winner leaves the Wishlist; the week moves to watching.
create function private.set_winner(p_week uuid, p_pick uuid, p_method text, p_tiebreak jsonb, p_now timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.weeks;
  v_pick public.picks;
begin
  select * into w from public.weeks where id = p_week;
  select * into v_pick from public.picks where id = p_pick;
  update public.weeks set
    status = 'watching',
    winner_pick_id = p_pick,
    winner_title_id = v_pick.title_id,
    winner_method = p_method,
    tiebreak = p_tiebreak,
    vote_closed_at = coalesce(vote_closed_at, p_now),
    shortlist_revealed_at = coalesce(shortlist_revealed_at, p_now)
  where id = p_week;

  update public.wishlist_items set removed_at = p_now
  where group_id = w.group_id and title_id = v_pick.title_id and removed_at is null;

  -- Everyone in the group when the vote closed counts toward "everyone rated" (8.7, 8.19).
  insert into public.week_members (week_id, profile_id, group_id)
  select p_week, m.profile_id, w.group_id
  from public.memberships m
  where m.group_id = w.group_id and m.status = 'active'
  on conflict do nothing;
  update public.week_members wm set counts_for_reveal = exists (
    select 1 from public.memberships m
    where m.group_id = w.group_id and m.profile_id = wm.profile_id and m.status = 'active'
  ) where wm.week_id = p_week;

  insert into public.activity (group_id, actor_id, kind, payload)
  values (w.group_id, v_pick.profile_id, 'week_winner', jsonb_build_object(
    'week_id', p_week, 'number', w.number, 'title_id', v_pick.title_id, 'method', p_method));
end;
$$;

-- Close picks (8.3, 8.4): at the deadline, or early in Small groups when every expected
-- picker has picked.
create function private.close_picks(p_week uuid, p_now timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.weeks;
  v_n integer;
  v_all_in boolean;
  v_fill record;
  v_only uuid;
begin
  select * into w from public.weeks where id = p_week for update skip locked;
  if not found or w.status <> 'picks' then
    return;
  end if;

  select bool_and(exists (select 1 from public.picks p where p.week_id = p_week and p.profile_id = wm.profile_id))
         and count(*) > 0
  into v_all_in
  from public.week_members wm
  join public.memberships m on m.group_id = wm.group_id and m.profile_id = wm.profile_id and m.status = 'active'
  where wm.week_id = p_week and wm.expected_picker;

  if p_now < w.picks_close_at and not (w.size_preset = 'small' and coalesce(v_all_in, false)) then
    return;
  end if;

  -- The same film picked twice (sealed modes) becomes one pick with both names.
  with dup as (
    select p.id, p.title_id, p.profile_id,
           first_value(p.id) over (partition by p.title_id order by p.created_at, p.id) as keep
    from public.picks p where p.week_id = p_week
  ),
  merged as (
    select keep, array_agg(profile_id) filter (where profile_id is not null) as others
    from dup where id <> keep group by keep
  )
  update public.picks p set also_picked_by = p.also_picked_by || merged.others
  from merged where p.id = merged.keep;
  delete from public.picks p
  using (
    select id, first_value(id) over (partition by title_id order by created_at, id) as keep
    from public.picks where week_id = p_week
  ) d
  where p.id = d.id and d.id <> d.keep;

  if w.pick_mode = 'nominate' then
    -- Large groups: the 4 most upvoted nominations go to the vote.
    update public.picks p set shortlisted = r.rn <= 4
    from (
      select p2.id, row_number() over (
        order by (select count(*) from public.pick_upvotes u where u.pick_id = p2.id) desc, p2.created_at, p2.id
      ) as rn
      from public.picks p2 where p2.week_id = p_week
    ) r
    where p.id = r.id;
  end if;

  select count(*) into v_n from public.picks where week_id = p_week and shortlisted;

  if v_n < 2 and not w.picks_extended then
    -- Extend once by 24 h; later deadlines move if it runs past them.
    update public.weeks set
      picks_extended = true,
      picks_close_at = picks_close_at + interval '24 hours',
      vote_close_at = case when picks_close_at + interval '24 hours' >= vote_close_at
                           then vote_close_at + interval '24 hours' else vote_close_at end,
      reveal_at = case when picks_close_at + interval '24 hours' >= vote_close_at
                       then reveal_at + interval '24 hours' else reveal_at end
    where id = p_week;
    return;
  end if;

  if v_n < 2 then
    -- Then the most wanted Wishlist films fill the gap.
    for v_fill in
      select wi.title_id, wi.pitch
      from public.wishlist_items wi
      join public.groups g on g.id = wi.group_id
      where wi.group_id = w.group_id and wi.removed_at is null
        and not exists (select 1 from public.picks p where p.week_id = p_week and p.title_id = wi.title_id)
        and (g.allow_rewatches or not private.group_watched(w.group_id, wi.title_id))
      order by (select count(*) from public.me_toos mt where mt.wishlist_item_id = wi.id) desc, wi.created_at, wi.id
      limit 2 - v_n
    loop
      insert into public.picks (group_id, week_id, profile_id, title_id, pitch, source)
      values (w.group_id, p_week, null, v_fill.title_id, v_fill.pitch, 'fill');
    end loop;
    select count(*) into v_n from public.picks where week_id = p_week and shortlisted;
  end if;

  -- Every shortlisted film gets the group's copy of the book.
  insert into public.group_titles (group_id, title_id, recommended_by, spine_color)
  select w.group_id, p.title_id, p.profile_id, p.spine_color
  from public.picks p where p.week_id = p_week
  on conflict (group_id, title_id) do update
    set spine_color = coalesce(public.group_titles.spine_color, excluded.spine_color);

  if v_n = 0 then
    update public.weeks set status = 'skipped', skip_reason = 'no_picks', shortlist_revealed_at = p_now, ended_at = p_now
    where id = p_week;
    return;
  end if;

  update public.weeks set shortlist_revealed_at = p_now where id = p_week;

  if v_n = 1 then
    select id into v_only from public.picks where week_id = p_week and shortlisted;
    perform private.set_winner(p_week, v_only, 'only_pick', null, p_now);
    return;
  end if;

  update public.weeks set status = 'voting' where id = p_week;
  -- Members who joined during picks vote; anyone joining from now waits for the next phase.
  insert into public.week_members (week_id, profile_id, group_id)
  select p_week, m.profile_id, w.group_id
  from public.memberships m where m.group_id = w.group_id and m.status = 'active'
  on conflict do nothing;
  update public.week_members wm set can_vote = exists (
    select 1 from public.memberships m
    where m.group_id = wm.group_id and m.profile_id = wm.profile_id and m.status = 'active'
  ) where wm.week_id = p_week;
end;
$$;

-- The options on a member's ballot: shortlisted picks that are not their own.
create function private.ballot_options(p_week uuid, p_profile uuid)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id from public.picks p
  where p.week_id = p_week and p.shortlisted
    and p.profile_id is distinct from p_profile
    and not (p_profile = any (p.also_picked_by));
$$;

-- Close the vote (8.5): at the deadline, or early in Small groups when everyone has voted.
create function private.close_vote(p_week uuid, p_now timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.weeks;
  v_all_in boolean;
  v_candidates jsonb;
  v_result jsonb;
  v_winner uuid;
  v_pick record;
begin
  select * into w from public.weeks where id = p_week for update skip locked;
  if not found or w.status <> 'voting' then
    return;
  end if;

  select bool_and(exists (select 1 from public.votes v where v.week_id = p_week and v.profile_id = wm.profile_id))
         and count(*) > 0
  into v_all_in
  from public.week_members wm
  join public.memberships m on m.group_id = wm.group_id and m.profile_id = wm.profile_id and m.status = 'active'
  where wm.week_id = p_week and wm.can_vote;

  if p_now < w.vote_close_at and not (w.size_preset = 'small' and coalesce(v_all_in, false)) then
    return;
  end if;

  -- Only ballots of members still in the group count.
  select jsonb_agg(jsonb_build_object(
    'pick_id', p.id,
    'points', coalesce(sc.points, 0),
    't1', coalesce(sc.t1, 0),
    'me_too', coalesce((
      select count(*) from public.me_toos mt
      join public.wishlist_items wi on wi.id = mt.wishlist_item_id
      where wi.group_id = w.group_id and wi.title_id = p.title_id and wi.removed_at is null), 0),
    'waited', case
      when p.profile_id is null then -1
      else coalesce((
        select extract(epoch from p_now - max(w2.vote_closed_at))::bigint
        from public.weeks w2 join public.picks p2 on p2.id = w2.winner_pick_id
        where w2.group_id = w.group_id and w2.id <> p_week and p2.profile_id = p.profile_id
      ), 999999999999) end,
    'draw', md5(p_week::text || p.id::text)
  ) order by p.created_at)
  into v_candidates
  from public.picks p
  left join lateral (
    select
      sum(case when w.vote_mode = 'ranked'
               then (select count(*) from private.ballot_options(p_week, v.profile_id)) - v.rank + 1
               else v.stars end) as points,
      count(*) filter (where (w.vote_mode = 'ranked' and v.rank = 1) or w.vote_mode = 'stars') as t1
    from public.votes v
    join public.memberships m on m.group_id = w.group_id and m.profile_id = v.profile_id and m.status = 'active'
    where v.pick_id = p.id
  ) sc on true
  where p.week_id = p_week and p.shortlisted;

  v_result := private.choose_winner(v_candidates);
  v_winner := (v_result ->> 'winner')::uuid;

  for v_pick in
    select p.* from public.picks p where p.week_id = p_week and p.id <> v_winner
  loop
    perform private.return_to_wishlist(w.group_id, v_pick.title_id, v_pick.profile_id, v_pick.pitch, v_pick.shortlisted, p_now);
  end loop;

  update public.weeks set vote_closed_at = p_now where id = p_week;
  perform private.set_winner(p_week, v_winner, 'vote', v_result, p_now);
end;
$$;

-- The reveal (8.7): early when everyone counted has rated or skipped (Small) or 60% have
-- rated (Medium, Large), with at least 2 ratings; otherwise at the deadline, which waits 48 h
-- once when there are fewer than 2 ratings. No ratings at all: the week is skipped.
create function private.maybe_reveal(p_week uuid, p_now timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.weeks;
  v_counted integer;
  v_done integer;
  v_rated_counted integer;
  v_ratings integer;
  v_early boolean;
  v_scores jsonb;
begin
  select * into w from public.weeks where id = p_week for update skip locked;
  if not found or w.status <> 'watching' then
    return;
  end if;

  select count(*),
         count(*) filter (where r.profile_id is not null or wm.rating_skipped_at is not null),
         count(*) filter (where r.profile_id is not null)
  into v_counted, v_done, v_rated_counted
  from public.week_members wm
  join public.memberships m on m.group_id = wm.group_id and m.profile_id = wm.profile_id and m.status = 'active'
  left join public.reviews r on r.week_id = wm.week_id and r.profile_id = wm.profile_id
  where wm.week_id = p_week and wm.counts_for_reveal;

  select count(*) into v_ratings from public.reviews where week_id = p_week;

  v_early := v_ratings >= 2 and v_counted > 0 and case w.reveal_rule
    when 'all_or_deadline' then v_done = v_counted
    else v_rated_counted >= ceil(v_counted * 0.6)
  end;

  if not v_early then
    if p_now < w.reveal_at then
      return;
    end if;
    if v_ratings < 2 and not w.reveal_extended then
      update public.weeks set reveal_extended = true, reveal_at = reveal_at + interval '48 hours' where id = p_week;
      return;
    end if;
    if v_ratings = 0 then
      update public.weeks set status = 'skipped', skip_reason = 'nobody_rated', ended_at = p_now where id = p_week;
      return;
    end if;
  end if;

  update public.weeks set status = 'revealed', revealed_at = p_now, ended_at = p_now where id = p_week;

  insert into public.reveal_entries (week_id, profile_id, group_id, title_id, sealed_score)
  select p_week, r.profile_id, w.group_id, w.winner_title_id, ra.score
  from public.reviews r
  join public.ratings ra on ra.profile_id = r.profile_id and ra.title_id = w.winner_title_id
  where r.week_id = p_week;

  select jsonb_agg(jsonb_build_object('profile_id', profile_id, 'score', sealed_score)) into v_scores
  from public.reveal_entries where week_id = p_week;

  insert into public.callouts (group_id, week_id, profile_id, score, others_average)
  select w.group_id, p_week, o.profile_id, o.score, o.others_average
  from private.outliers(v_scores, w.size_preset) o;

  insert into public.activity (group_id, kind, payload)
  values (w.group_id, 'week_revealed', jsonb_build_object('week_id', p_week, 'number', w.number, 'title_id', w.winner_title_id));
end;
$$;

create function private.step_week(p_week uuid, p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  select status into v_status from public.weeks where id = p_week;
  if v_status = 'picks' then
    perform private.close_picks(p_week, p_now);
    select status into v_status from public.weeks where id = p_week;
  end if;
  if v_status = 'voting' then
    perform private.close_vote(p_week, p_now);
    select status into v_status from public.weeks where id = p_week;
  end if;
  if v_status = 'watching' then
    perform private.maybe_reveal(p_week, p_now);
  end if;
end;
$$;

-- Run by pg_cron every minute. Safe to run any number of times.
create function private.tick(p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  for v_id in select id from public.weeks where status in ('picks', 'voting', 'watching') order by created_at loop
    perform private.step_week(v_id, p_now);
  end loop;
  for v_id in select id from public.groups where deleted_at is null and not paused loop
    perform private.ensure_week(v_id, p_now);
  end loop;
end;
$$;

revoke execute on function private.choose_winner(jsonb), private.outliers(jsonb, text),
  private.local_week_start(text, smallint, time, timestamptz), private.local_deadline(text, timestamp, integer),
  private.ensure_week(uuid, timestamptz), private.return_to_wishlist(uuid, uuid, uuid, text, boolean, timestamptz),
  private.set_winner(uuid, uuid, text, jsonb, timestamptz), private.close_picks(uuid, timestamptz),
  private.ballot_options(uuid, uuid), private.close_vote(uuid, timestamptz), private.maybe_reveal(uuid, timestamptz),
  private.step_week(uuid, timestamptz), private.tick(timestamptz)
  from public, anon, authenticated;
grant execute on function private.group_watched(uuid, uuid) to authenticated;

select cron.schedule('movie-club-tick', '* * * * *', 'select private.tick()');

-- ---------------------------------------------------------------------------
-- RPCs: what members do
-- ---------------------------------------------------------------------------

create function private.week_for_member(p_week uuid)
returns public.weeks
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.weeks;
begin
  select * into w from public.weeks where id = p_week for update;
  if not found or not private.is_member(w.group_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return w;
end;
$$;

-- Pick a film for this week (8.3). One pick per member; picking again replaces it.
create function public.make_pick(p_week uuid, p_title uuid, p_pitch text default null, p_spine_color text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
  w public.weeks := private.week_for_member(p_week);
  wm public.week_members;
  v_pitch text := nullif(btrim(coalesce(p_pitch, '')), '');
  v_source text;
  v_id uuid;
begin
  if w.status <> 'picks' then
    raise exception 'picks_closed' using errcode = '22023';
  end if;
  select * into wm from public.week_members where week_id = p_week and profile_id = v_me;
  if not found then
    raise exception 'next_week' using errcode = '42501';
  end if;
  if w.pick_mode = 'rotation' and not wm.expected_picker then
    raise exception 'not_your_turn' using errcode = '42501';
  end if;
  if not exists (select 1 from public.titles where id = p_title) then
    raise exception 'no_such_title' using errcode = '22023';
  end if;
  if char_length(v_pitch) > 140 then
    raise exception 'pitch_too_long' using errcode = '22023';
  end if;
  if p_spine_color is not null and p_spine_color !~ '^#[0-9a-f]{6}$' then
    p_spine_color := null;
  end if;
  if private.group_watched(w.group_id, p_title)
     and not (select allow_rewatches from public.groups where id = w.group_id) then
    raise exception 'already_watched' using errcode = '22023';
  end if;
  if w.pick_mode = 'nominate' and exists (
    select 1 from public.picks where week_id = p_week and title_id = p_title and profile_id is distinct from v_me
  ) then
    raise exception 'already_nominated' using errcode = '22023';
  end if;

  v_source := case when exists (
    select 1 from public.wishlist_items where group_id = w.group_id and title_id = p_title and removed_at is null
  ) then 'wishlist' else 'search' end;

  delete from public.picks where week_id = p_week and profile_id = v_me and title_id <> p_title;
  insert into public.picks (group_id, week_id, profile_id, title_id, pitch, source, spine_color)
  values (w.group_id, p_week, v_me, p_title, v_pitch, v_source, p_spine_color)
  on conflict (week_id, profile_id) where profile_id is not null
  do update set pitch = excluded.pitch, spine_color = coalesce(excluded.spine_color, public.picks.spine_color)
  returning id into v_id;

  perform private.step_week(p_week);
  return v_id;
end;
$$;

create function public.withdraw_pick(p_week uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.weeks := private.week_for_member(p_week);
begin
  if w.status <> 'picks' then
    raise exception 'picks_closed' using errcode = '22023';
  end if;
  delete from public.picks where week_id = p_week and profile_id = private.current_profile_id();
end;
$$;

-- Upvote a nomination (Large groups, 8.3).
create function public.set_upvote(p_pick uuid, p_on boolean)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
  v_pick public.picks;
  w public.weeks;
begin
  select * into v_pick from public.picks where id = p_pick;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  w := private.week_for_member(v_pick.week_id);
  if w.pick_mode <> 'nominate' or w.status <> 'picks' then
    raise exception 'not_open' using errcode = '22023';
  end if;
  if v_pick.profile_id = v_me then
    raise exception 'own_pick' using errcode = '22023';
  end if;
  if p_on then
    insert into public.pick_upvotes (pick_id, profile_id, group_id) values (p_pick, v_me, w.group_id)
    on conflict do nothing;
  else
    delete from public.pick_upvotes where pick_id = p_pick and profile_id = v_me;
  end if;
  return (select count(*)::int from public.pick_upvotes where pick_id = p_pick);
end;
$$;

-- Vote (8.5). Ranked: p_ballot is an array of every pick on your ballot, best first.
-- Stars: p_ballot is {"<pick id>": stars}, exactly 3 stars in all. Never your own pick.
create function public.cast_vote(p_week uuid, p_ballot jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
  w public.weeks := private.week_for_member(p_week);
  v_options uuid[];
  v_given uuid[];
  v_total integer;
begin
  if w.status <> 'voting' then
    raise exception 'voting_closed' using errcode = '22023';
  end if;
  if not exists (select 1 from public.week_members where week_id = p_week and profile_id = v_me and can_vote) then
    raise exception 'next_week' using errcode = '42501';
  end if;
  select array_agg(o order by o) into v_options from private.ballot_options(p_week, v_me) o;

  delete from public.votes where week_id = p_week and profile_id = v_me;

  if w.vote_mode = 'ranked' then
    if jsonb_typeof(p_ballot) <> 'array' then
      raise exception 'bad_ballot' using errcode = '22023';
    end if;
    select array_agg(e::uuid order by e::uuid) into v_given from jsonb_array_elements_text(p_ballot) e;
    if v_given is distinct from v_options or jsonb_array_length(p_ballot) <> cardinality(v_options) then
      raise exception 'rank_every_pick' using errcode = '22023';
    end if;
    insert into public.votes (week_id, profile_id, pick_id, group_id, rank)
    select p_week, v_me, e::uuid, w.group_id, n
    from jsonb_array_elements_text(p_ballot) with ordinality as t(e, n);
  else
    if jsonb_typeof(p_ballot) <> 'object' then
      raise exception 'bad_ballot' using errcode = '22023';
    end if;
    if exists (
      select 1 from jsonb_each_text(p_ballot) e
      where not (e.key::uuid = any (v_options)) or e.value::int not between 1 and 3
    ) then
      raise exception 'bad_ballot' using errcode = '22023';
    end if;
    select coalesce(sum(e.value::int), 0) into v_total from jsonb_each_text(p_ballot) e;
    if v_total <> 3 then
      raise exception 'three_stars' using errcode = '22023';
    end if;
    insert into public.votes (week_id, profile_id, pick_id, group_id, stars)
    select p_week, v_me, e.key::uuid, w.group_id, e.value::int from jsonb_each_text(p_ballot) e;
  end if;

  perform private.step_week(p_week);
end;
$$;

-- Mark watched (8.6). Per person; any member can mark a film they saw before joining.
create function public.mark_watched(p_title uuid, p_group uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
begin
  if v_me is null then
    raise exception 'no_profile' using errcode = '42501';
  end if;
  if p_group is not null and not private.is_member(p_group) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  if not exists (select 1 from public.titles where id = p_title) then
    raise exception 'no_such_title' using errcode = '22023';
  end if;
  insert into public.watch_log (profile_id, title_id, via_group_id) values (v_me, p_title, p_group)
  on conflict do nothing;
end;
$$;

-- Undo within 10 minutes, and only before rating.
create function public.unmark_watched(p_title uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
begin
  if exists (select 1 from public.ratings where profile_id = v_me and title_id = p_title) then
    raise exception 'already_rated' using errcode = '22023';
  end if;
  delete from public.watch_log
  where profile_id = v_me and title_id = p_title and watched_at > now() - interval '10 minutes';
  if not found and exists (select 1 from public.watch_log where profile_id = v_me and title_id = p_title) then
    raise exception 'too_late' using errcode = '22023';
  end if;
end;
$$;

-- Rate this week's film (7.10, 8.7, 8.8, 8.12). Sealed until the reveal. After the reveal a
-- first rating joins as a late entry; a change to an existing one is "changed my mind" in
-- every group that revealed this film with you in it.
create function public.rate_title(
  p_week uuid,
  p_score numeric,
  p_review text default null,
  p_crafts jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
  w public.weeks := private.week_for_member(p_week);
  v_old numeric;
  v_review text := nullif(btrim(coalesce(p_review, '')), '');
  v_late boolean := false;
  v_others numeric;
  v_craft text;
begin
  if w.status not in ('watching', 'revealed') or w.winner_title_id is null then
    raise exception 'nothing_to_rate' using errcode = '22023';
  end if;
  if p_score is null or p_score < 0.5 or p_score > 5 or p_score * 2 <> trunc(p_score * 2) then
    raise exception 'bad_score' using errcode = '22023';
  end if;
  if char_length(v_review) > 5000 then
    raise exception 'review_too_long' using errcode = '22023';
  end if;
  p_crafts := coalesce(p_crafts, '{}'::jsonb);
  for v_craft in select jsonb_object_keys(p_crafts) loop
    if v_craft not in ('direction', 'writing', 'cinematography', 'music', 'editing', 'performances')
       or (p_crafts ->> v_craft is not null and (p_crafts ->> v_craft)::int not between 1 and 5) then
      raise exception 'bad_craft' using errcode = '22023';
    end if;
  end loop;

  insert into public.watch_log (profile_id, title_id, via_group_id) values (v_me, w.winner_title_id, w.group_id)
  on conflict do nothing;

  select score into v_old from public.ratings where profile_id = v_me and title_id = w.winner_title_id;
  insert into public.ratings (profile_id, title_id, score) values (v_me, w.winner_title_id, p_score)
  on conflict (profile_id, title_id) do update set score = excluded.score, updated_at = now();
  if v_old is distinct from p_score then
    insert into public.rating_versions (profile_id, title_id, score) values (v_me, w.winner_title_id, p_score);
  end if;

  insert into public.reviews (
    week_id, profile_id, group_id, title_id, body,
    craft_direction, craft_writing, craft_cinematography, craft_music, craft_editing, craft_performances
  ) values (
    p_week, v_me, w.group_id, w.winner_title_id, v_review,
    (p_crafts ->> 'direction')::smallint, (p_crafts ->> 'writing')::smallint,
    (p_crafts ->> 'cinematography')::smallint, (p_crafts ->> 'music')::smallint,
    (p_crafts ->> 'editing')::smallint, (p_crafts ->> 'performances')::smallint
  )
  on conflict (week_id, profile_id) do update set
    body = excluded.body,
    craft_direction = excluded.craft_direction, craft_writing = excluded.craft_writing,
    craft_cinematography = excluded.craft_cinematography, craft_music = excluded.craft_music,
    craft_editing = excluded.craft_editing, craft_performances = excluded.craft_performances,
    updated_at = now();
  update public.week_members set rating_skipped_at = null where week_id = p_week and profile_id = v_me;

  if w.status = 'revealed' and not exists (select 1 from public.reveal_entries where week_id = p_week and profile_id = v_me) then
    v_late := true;
    insert into public.reveal_entries (week_id, profile_id, group_id, title_id, sealed_score, late)
    values (p_week, v_me, w.group_id, w.winner_title_id, p_score, true);
    -- Late call-outs only in Small groups, where everyone sees every name.
    if w.size_preset = 'small' then
      select avg(ra.score) into v_others
      from public.reveal_entries re
      join public.ratings ra on ra.profile_id = re.profile_id and ra.title_id = re.title_id
      where re.week_id = p_week and re.profile_id <> v_me;
      if v_others is not null and abs(p_score - v_others) >= 1.5 then
        insert into public.callouts (group_id, week_id, profile_id, score, others_average)
        values (w.group_id, p_week, v_me, p_score, round(v_others, 2))
        on conflict (week_id, profile_id) do nothing;
      end if;
    end if;
  end if;

  if v_old is not null and v_old <> p_score then
    insert into public.mind_changes (group_id, week_id, profile_id, from_score, to_score)
    select re.group_id, re.week_id, v_me, v_old, p_score
    from public.reveal_entries re
    join public.weeks w2 on w2.id = re.week_id and w2.status = 'revealed'
    where re.profile_id = v_me and re.title_id = w.winner_title_id
      and not (v_late and re.week_id = p_week);
  end if;

  perform private.step_week(p_week);
end;
$$;

-- Skip this week (8.19): so you do not hold up an early reveal. p_on false takes it back.
create function public.skip_rating(p_week uuid, p_on boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.weeks := private.week_for_member(p_week);
begin
  if w.status <> 'watching' then
    raise exception 'not_open' using errcode = '22023';
  end if;
  update public.week_members set rating_skipped_at = case when p_on then now() end
  where week_id = p_week and profile_id = private.current_profile_id();
  perform private.step_week(p_week);
end;
$$;

create function public.dismiss_callout(p_week uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.callouts set dismissed_at = now()
  where week_id = p_week and profile_id = private.current_profile_id();
$$;

-- Admin override (8.5): before anyone has rated, logged as "chosen by admin".
create function public.override_winner(p_week uuid, p_pick uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.weeks := private.week_for_member(p_week);
  v_old public.picks;
begin
  if not private.is_admin(w.group_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if w.status <> 'watching' or exists (select 1 from public.reviews where week_id = p_week) then
    raise exception 'too_late' using errcode = '22023';
  end if;
  if not exists (select 1 from public.picks where id = p_pick and week_id = p_week and shortlisted) or p_pick = w.winner_pick_id then
    raise exception 'bad_pick' using errcode = '22023';
  end if;
  select * into v_old from public.picks where id = w.winner_pick_id;
  if found then
    perform private.return_to_wishlist(w.group_id, v_old.title_id, v_old.profile_id, v_old.pitch, false, now());
  end if;
  perform private.set_winner(p_week, p_pick, 'admin',
    coalesce(w.tiebreak, '{}'::jsonb) || jsonb_build_object('overridden_by', private.current_profile_id(), 'previous', w.winner_pick_id),
    now());
end;
$$;

-- Admins can skip a week (8.19); the next one starts on the next week-start day.
create function public.admin_skip_week(p_week uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.weeks := private.week_for_member(p_week);
begin
  if not private.is_admin(w.group_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if w.status not in ('picks', 'voting', 'watching') then
    raise exception 'not_open' using errcode = '22023';
  end if;
  update public.weeks set status = 'skipped', skip_reason = 'admin', ended_at = now() where id = p_week;
end;
$$;

-- Who has picked, voted, watched and rated: never what (Home progress).
create function public.week_progress(p_week uuid)
returns table (
  profile_id uuid, expected_picker boolean, can_vote boolean, counts_for_reveal boolean,
  picked boolean, voted boolean, watched boolean, rated boolean, skipped boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  w public.weeks;
begin
  select * into w from public.weeks where id = p_week;
  if not found or not private.is_member(w.group_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return query
  select wm.profile_id, wm.expected_picker, wm.can_vote, wm.counts_for_reveal,
    exists (select 1 from public.picks p where p.week_id = p_week and (p.profile_id = wm.profile_id or wm.profile_id = any (p.also_picked_by))),
    exists (select 1 from public.votes v where v.week_id = p_week and v.profile_id = wm.profile_id),
    w.winner_title_id is not null and exists (select 1 from public.watch_log l where l.profile_id = wm.profile_id and l.title_id = w.winner_title_id),
    exists (select 1 from public.reviews r where r.week_id = p_week and r.profile_id = wm.profile_id),
    wm.rating_skipped_at is not null
  from public.week_members wm
  join public.memberships m on m.group_id = wm.group_id and m.profile_id = wm.profile_id and m.status = 'active'
  where wm.week_id = p_week;
end;
$$;

-- The verdict (7.9, 8.7, 8.8, 8.12, 8.19). Only for members who watched, after the reveal.
create function public.week_verdict(p_week uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  w public.weeks;
  v_entries jsonb;
  v_avg numeric;
  v_low numeric;
  v_high numeric;
  v_crafts jsonb;
  v_split jsonb;
begin
  if not private.verdict_open(p_week) then
    raise exception 'sealed' using errcode = '42501';
  end if;
  select * into w from public.weeks where id = p_week;

  select jsonb_agg(jsonb_build_object(
      'profile_id', re.profile_id, 'sealed', re.sealed_score, 'score', ra.score, 'late', re.late,
      'review', r.body,
      'crafts', jsonb_build_object('direction', r.craft_direction, 'writing', r.craft_writing,
        'cinematography', r.craft_cinematography, 'music', r.craft_music, 'editing', r.craft_editing,
        'performances', r.craft_performances)
    ) order by ra.score desc, re.created_at),
    round(avg(ra.score), 1), min(ra.score), max(ra.score)
  into v_entries, v_avg, v_low, v_high
  from public.reveal_entries re
  join public.ratings ra on ra.profile_id = re.profile_id and ra.title_id = re.title_id
  left join public.reviews r on r.week_id = re.week_id and r.profile_id = re.profile_id
  where re.week_id = p_week;

  with c as (
    select k.craft, v.val
    from public.reviews r
    cross join lateral (values
      ('direction', r.craft_direction), ('writing', r.craft_writing), ('cinematography', r.craft_cinematography),
      ('music', r.craft_music), ('editing', r.craft_editing), ('performances', r.craft_performances)
    ) as v(craft, val)
    cross join lateral (select v.craft) k
    where r.week_id = p_week and v.val is not null
      and exists (select 1 from public.reveal_entries re where re.week_id = p_week and re.profile_id = r.profile_id)
  ),
  s as (
    select craft, count(*) as n, round(avg(val), 1) as average, round(stddev_pop(val), 2) as spread
    from c group by craft having count(*) >= 3
  )
  select jsonb_agg(jsonb_build_object('craft', craft, 'n', n, 'average', average, 'spread', spread) order by spread desc, craft),
         (select jsonb_build_object('craft', craft, 'spread', spread) from s where spread > 0 order by spread desc, craft limit 1)
  into v_crafts, v_split
  from s;

  return jsonb_build_object(
    'week_id', p_week,
    'title_id', w.winner_title_id,
    'count', coalesce(jsonb_array_length(v_entries), 0),
    'average', v_avg,
    'low', v_low,
    'high', v_high,
    'fans', case when v_high - v_low >= 1 then (
      select jsonb_agg(re.profile_id) from public.reveal_entries re
      join public.ratings ra on ra.profile_id = re.profile_id and ra.title_id = re.title_id
      where re.week_id = p_week and ra.score = v_high) end,
    'critics', case when v_high - v_low >= 1 then (
      select jsonb_agg(re.profile_id) from public.reveal_entries re
      join public.ratings ra on ra.profile_id = re.profile_id and ra.title_id = re.title_id
      where re.week_id = p_week and ra.score = v_low) end,
    'crafts', coalesce(v_crafts, '[]'::jsonb),
    'craft_split', v_split,
    'entries', coalesce(v_entries, '[]'::jsonb),
    'callouts', coalesce((
      select jsonb_agg(jsonb_build_object('profile_id', profile_id, 'score', score, 'others_average', others_average,
        'dismissed', dismissed_at is not null) order by abs(score - others_average) desc)
      from public.callouts where week_id = p_week), '[]'::jsonb),
    'mind_changes', coalesce((
      select jsonb_agg(jsonb_build_object('profile_id', profile_id, 'from', from_score, 'to', to_score, 'at', created_at)
        order by created_at)
      from public.mind_changes where week_id = p_week), '[]'::jsonb)
  );
end;
$$;

-- The History shelf (7.15): every finished week, newest first. The average shows only to
-- members who have watched the film (the spoiler gate).
create function public.history_weeks(p_group uuid)
returns table (
  week_id uuid, number integer, status text, skip_reason text, ended_at timestamptz,
  winner_title_id uuid, winner_pick_id uuid, winner_method text, recommended_by uuid,
  average numeric, ratings integer, watched boolean, picks jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_member(p_group) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return query
  select w.id, w.number, w.status, w.skip_reason, w.ended_at,
    w.winner_title_id, w.winner_pick_id, w.winner_method,
    (select p.profile_id from public.picks p where p.id = w.winner_pick_id),
    case when private.verdict_open(w.id) then (
      select round(avg(ra.score), 1) from public.reveal_entries re
      join public.ratings ra on ra.profile_id = re.profile_id and ra.title_id = re.title_id
      where re.week_id = w.id) end,
    (select count(*)::int from public.reveal_entries re where re.week_id = w.id),
    w.winner_title_id is not null and private.has_watched(w.winner_title_id),
    coalesce((
      select jsonb_agg(jsonb_build_object('pick_id', p.id, 'title_id', p.title_id, 'profile_id', p.profile_id,
        'also_picked_by', p.also_picked_by, 'source', p.source, 'pitch', p.pitch) order by p.created_at)
      from public.picks p where p.week_id = w.id and p.shortlisted), '[]'::jsonb)
  from public.weeks w
  where w.group_id = p_group and w.status in ('revealed', 'skipped')
  order by w.number desc;
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.make_pick(uuid, uuid, text, text)', 'public.withdraw_pick(uuid)', 'public.set_upvote(uuid, boolean)',
    'public.cast_vote(uuid, jsonb)', 'public.mark_watched(uuid, uuid)', 'public.unmark_watched(uuid)',
    'public.rate_title(uuid, numeric, text, jsonb)', 'public.skip_rating(uuid, boolean)', 'public.dismiss_callout(uuid)',
    'public.override_winner(uuid, uuid)', 'public.admin_skip_week(uuid)', 'public.week_progress(uuid)',
    'public.week_verdict(uuid)', 'public.history_weeks(uuid)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;
revoke execute on function private.week_for_member(uuid) from public, anon, authenticated;
-- ===== supabase/migrations/20261205000600_discussion.sql =====
-- Phase 4: Discussion (PRD 7.12, 8.9 to 8.14, 9.4 to 9.6; PLAN 3.2).
-- Takes and their 5-step slider, replies two levels deep with attachments and reactions,
-- the "changed my mind" credit, and Making Of links. Everything carries group_id; who can
-- read what is decided here by RLS, through the discussion gate:
--   member, has watched the film, and (has their own rating or the week has revealed).

-- Tables ----------------------------------------------------------------------------------------

create table public.takes (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  week_id uuid not null references public.weeks (id) on delete cascade,
  title_id uuid not null references public.titles (id),
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null,
  at_seconds integer check (at_seconds >= 0),
  is_callout_answer boolean not null default false,
  pinned_at timestamptz,
  hidden_at timestamptz,
  deleted_at timestamptz,
  edited_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  check (deleted_at is not null or char_length(body) between 1 and 200)
);
create index takes_week_idx on public.takes (week_id, created_at desc);

create table public.take_responses (
  take_id uuid not null references public.takes (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  week_id uuid not null references public.weeks (id) on delete cascade,
  step smallint not null check (step between -2 and 2),
  reason text check (char_length(reason) <= 140),
  updated_at timestamptz not null default now(),
  primary key (take_id, profile_id),
  check (step <> 0 or reason is null)
);
create index take_responses_week_idx on public.take_responses (week_id);

create table public.replies (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  week_id uuid not null references public.weeks (id) on delete cascade,
  take_id uuid not null references public.takes (id) on delete cascade,
  parent_id uuid references public.replies (id) on delete cascade,
  quoted_reply_id uuid references public.replies (id) on delete set null,
  depth smallint not null check (depth between 0 and 2),
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null,
  mentions uuid[] not null default '{}',
  at_seconds integer check (at_seconds >= 0),
  edited_at timestamptz,
  hidden_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  check (deleted_at is not null or char_length(body) between 1 and 2000),
  check ((depth = 0) = (parent_id is null))
);
create index replies_take_idx on public.replies (take_id, created_at);
create index replies_week_idx on public.replies (week_id);

-- A person (from the credits), another film, a link or an uploaded image (8.13).
-- The timestamp attachment is the post's own at_seconds.
create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  week_id uuid not null references public.weeks (id) on delete cascade,
  take_id uuid references public.takes (id) on delete cascade,
  reply_id uuid references public.replies (id) on delete cascade,
  kind text not null check (kind in ('person', 'film', 'link', 'image')),
  payload jsonb not null check (pg_column_size(payload) <= 2048),
  position smallint not null default 0,
  check ((take_id is null) <> (reply_id is null))
);
create index attachments_take_idx on public.attachments (take_id);
create index attachments_reply_idx on public.attachments (reply_id);

create table public.reactions (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  target_type text not null check (target_type in ('take', 'reply')),
  target_id uuid not null,
  group_id uuid not null references public.groups (id) on delete cascade,
  week_id uuid not null references public.weeks (id) on delete cascade,
  emoji text not null check (emoji in ('👍', '😂', '😮', '🔥', '❤️', '🍿')),
  created_at timestamptz not null default now(),
  primary key (profile_id, target_type, target_id)
);
create index reactions_week_idx on public.reactions (week_id);

-- "Changed my mind" (8.12): a mind change credited to a take or a reply; one point each.
create table public.persuasion_credits (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  week_id uuid not null references public.weeks (id) on delete cascade,
  mind_change_id uuid not null unique references public.mind_changes (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  credited_profile_id uuid not null references public.profiles (id) on delete cascade,
  take_id uuid references public.takes (id) on delete cascade,
  reply_id uuid references public.replies (id) on delete cascade,
  created_at timestamptz not null default now(),
  check ((take_id is null) <> (reply_id is null))
);
create index persuasion_credits_week_idx on public.persuasion_credits (week_id);

alter table public.callouts add column answered_take_id uuid references public.takes (id) on delete set null;

-- Making Of links (8.14, 9.5).
create table public.links (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  title_id uuid not null references public.titles (id),
  url text not null check (char_length(url) <= 2000 and url ~* '^https?://'),
  normalized_url text not null,
  tag text not null check (tag in ('interview', 'bts', 'article', 'trivia', 'theory', 'review', 'clip', 'podcast', 'essay')),
  note text check (char_length(note) <= 140),
  contains_spoilers boolean not null default true,
  preview jsonb not null default '{}' check (pg_column_size(preview) <= 4096),
  shared_by uuid not null references public.profiles (id) on delete cascade,
  pinned_at timestamptz,
  hidden_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  unique (group_id, title_id, normalized_url)
);

create table public.link_sharers (
  link_id uuid not null references public.links (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (link_id, profile_id)
);

create table public.link_likes (
  link_id uuid not null references public.links (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  primary key (link_id, profile_id)
);

-- Helpers -----------------------------------------------------------------------------------------

-- The discussion gate (PLAN 3.3): member, watched, and own rating or the week revealed.
create function private.can_discuss(p_week uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.weeks w
    where w.id = p_week
      and w.winner_title_id is not null
      and w.status in ('watching', 'revealed')
      and private.is_member(w.group_id)
      and private.has_watched(w.winner_title_id)
      and (
        w.status = 'revealed'
        or exists (
          select 1 from public.ratings r
          where r.profile_id = private.current_profile_id() and r.title_id = w.winner_title_id
        )
      )
  );
$$;

-- Hidden posts: only their author and admins still see them (moderation, Phase 5).
create function private.can_see_post(p_group uuid, p_author uuid, p_hidden timestamptz)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_hidden is null or p_author = private.current_profile_id() or private.is_admin(p_group);
$$;

create function private.link_visible(p_link uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.links l
    where l.id = p_link
      and private.is_member(l.group_id)
      and l.deleted_at is null
      and (not l.contains_spoilers or l.shared_by = private.current_profile_id() or private.has_watched(l.title_id))
      and private.can_see_post(l.group_id, l.shared_by, l.hidden_at)
  );
$$;

-- The same URL twice is one card (8.14): lower-case host, no www, no tracking parameters,
-- no fragment, no trailing slash; YouTube short and Shorts links become watch?v= links.
create function private.normalize_url(p_url text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  m text[];
  v_scheme text;
  v_host text;
  v_path text;
  v_query text;
  v_keep text[] := '{}';
  v_param text;
begin
  m := regexp_match(btrim(p_url), '^(https?)://([^/?#]+)([^?#]*)(\?[^#]*)?', 'i');
  if m is null then
    return null;
  end if;
  v_scheme := 'https';
  v_host := regexp_replace(lower(m[2]), '^(www\.|m\.)', '');
  v_host := regexp_replace(v_host, ':(80|443)$', '');
  v_path := coalesce(nullif(regexp_replace(m[3], '/+$', ''), ''), '');
  v_query := coalesce(substr(m[4], 2), '');

  if v_host = 'youtu.be' and v_path ~ '^/[A-Za-z0-9_-]+' then
    return 'https://youtube.com/watch?v=' || substring(v_path from '^/([A-Za-z0-9_-]+)');
  end if;
  if v_host = 'youtube.com' and v_path ~ '^/(shorts|embed|live)/[A-Za-z0-9_-]+' then
    return 'https://youtube.com/watch?v=' || substring(v_path from '^/(?:shorts|embed|live)/([A-Za-z0-9_-]+)');
  end if;
  if v_host = 'youtube.com' and v_path = '/watch' then
    v_param := substring(v_query from '(?:^|&)v=([A-Za-z0-9_-]+)');
    if v_param is not null then
      return 'https://youtube.com/watch?v=' || v_param;
    end if;
  end if;

  if v_query <> '' then
    foreach v_param in array string_to_array(v_query, '&') loop
      if v_param <> '' and lower(split_part(v_param, '=', 1)) !~
         '^(utm_.*|fbclid|gclid|dclid|msclkid|mc_cid|mc_eid|igsh|igshid|si|feature|ref|ref_src|ref_url|share|s|t|_hsenc|_hsmi|yclid|spm)$' then
        v_keep := v_keep || v_param;
      end if;
    end loop;
  end if;
  return v_scheme || '://' || v_host || v_path
    || case when cardinality(v_keep) > 0 then '?' || array_to_string((select array_agg(x order by x) from unnest(v_keep) x), '&') else '' end;
end;
$$;

-- How evenly the group is split between agree and disagree (8.9): 1 is 50/50, 0 is one-sided.
-- Needs at least 3 responses (unsure counts towards the 3, not towards either side).
create function private.split_score(p_agree integer, p_disagree integer, p_total integer)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case
    when p_total < 3 or p_agree + p_disagree = 0 then null
    else round(1 - abs(p_agree - p_disagree)::numeric / (p_agree + p_disagree), 3)
  end;
$$;

-- Only these helpers: the engine functions stay revoked from members (Phase 3).
grant execute on function private.can_discuss(uuid), private.can_see_post(uuid, uuid, timestamptz),
  private.link_visible(uuid), private.normalize_url(text), private.split_score(integer, integer, integer)
  to authenticated, service_role;

-- RLS -------------------------------------------------------------------------------------------

alter table public.takes enable row level security;
alter table public.take_responses enable row level security;
alter table public.replies enable row level security;
alter table public.attachments enable row level security;
alter table public.reactions enable row level security;
alter table public.persuasion_credits enable row level security;
alter table public.links enable row level security;
alter table public.link_sharers enable row level security;
alter table public.link_likes enable row level security;

create policy takes_select on public.takes for select to authenticated
  using (private.can_discuss(week_id) and private.can_see_post(group_id, author_id, hidden_at));
create policy take_responses_select on public.take_responses for select to authenticated
  using (private.can_discuss(week_id));
create policy replies_select on public.replies for select to authenticated
  using (private.can_discuss(week_id) and private.can_see_post(group_id, author_id, hidden_at));
create policy attachments_select on public.attachments for select to authenticated
  using (private.can_discuss(week_id));
create policy reactions_select on public.reactions for select to authenticated
  using (private.can_discuss(week_id));
create policy persuasion_credits_select on public.persuasion_credits for select to authenticated
  using (private.can_discuss(week_id));
create policy links_select on public.links for select to authenticated
  using (private.link_visible(id));
create policy link_sharers_select on public.link_sharers for select to authenticated
  using (private.link_visible(link_id));
create policy link_likes_select on public.link_likes for select to authenticated
  using (private.link_visible(link_id));

revoke all on public.takes, public.take_responses, public.replies, public.attachments, public.reactions,
  public.persuasion_credits, public.links, public.link_sharers, public.link_likes from anon;
revoke insert, update, delete on public.takes, public.take_responses, public.replies, public.attachments,
  public.reactions, public.persuasion_credits, public.links, public.link_sharers, public.link_likes from authenticated;
grant select on public.takes, public.take_responses, public.replies, public.attachments, public.reactions,
  public.persuasion_credits, public.links, public.link_sharers, public.link_likes to authenticated;

-- Live updates (9.6 step 4): Realtime applies the select policies above to each subscriber.
alter publication supabase_realtime add table public.takes, public.take_responses, public.replies,
  public.reactions, public.persuasion_credits, public.links, public.link_likes, public.link_sharers;

-- Images in replies: private bucket, folder per group then uploader; signed URLs to read.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('reply-images', 'reply-images', false, 5 * 1024 * 1024, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

create policy "reply images read" on storage.objects for select to authenticated
  using (bucket_id = 'reply-images' and private.is_member(((storage.foldername(name))[1])::uuid));
create policy "reply images insert" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'reply-images'
    and private.is_member(((storage.foldername(name))[1])::uuid)
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );

-- RPCs ------------------------------------------------------------------------------------------

create function private.discuss_week(p_week uuid)
returns public.weeks
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.weeks;
begin
  select * into w from public.weeks where id = p_week;
  if not found or not private.is_member(w.group_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not private.can_discuss(p_week) then
    raise exception 'not_yet' using errcode = '42501';
  end if;
  return w;
end;
$$;

create function private.check_at_seconds(p_title uuid, p_at integer)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_runtime smallint;
begin
  if p_at is null then
    return;
  end if;
  select runtime into v_runtime from public.titles where id = p_title;
  if p_at < 0 or (v_runtime is not null and v_runtime > 0 and p_at > v_runtime * 60) then
    raise exception 'bad_timestamp' using errcode = '22023';
  end if;
end;
$$;

-- Attachments arrive as [{kind, ...payload}], at most 4 per post.
create function private.add_attachments(p_group uuid, p_week uuid, p_take uuid, p_reply uuid, p_items jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item jsonb;
  v_i integer := 0;
  v_kind text;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    return;
  end if;
  if jsonb_array_length(p_items) > 4 then
    raise exception 'too_many_attachments' using errcode = '22023';
  end if;
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_kind := v_item ->> 'kind';
    if v_kind = 'link' and coalesce(v_item ->> 'url', '') !~* '^https?://' then
      raise exception 'bad_attachment' using errcode = '22023';
    elsif v_kind = 'image' and coalesce(v_item ->> 'path', '') not like p_group::text || '/' || auth.uid()::text || '/%' then
      raise exception 'bad_attachment' using errcode = '22023';
    elsif v_kind in ('person', 'film') and coalesce(v_item ->> 'name', v_item ->> 'title', '') = '' then
      raise exception 'bad_attachment' using errcode = '22023';
    elsif v_kind is null or v_kind not in ('person', 'film', 'link', 'image') then
      raise exception 'bad_attachment' using errcode = '22023';
    end if;
    insert into public.attachments (group_id, week_id, take_id, reply_id, kind, payload, position)
    values (p_group, p_week, p_take, p_reply, v_kind, v_item - 'kind', v_i);
    v_i := v_i + 1;
  end loop;
end;
$$;

-- Post a take (8.9, 9.6). With p_callout, it answers this member's call-out (8.11).
create function public.post_take(
  p_week uuid,
  p_body text,
  p_at_seconds integer default null,
  p_attachments jsonb default '[]'::jsonb,
  p_callout boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
  w public.weeks := private.discuss_week(p_week);
  v_body text := btrim(coalesce(p_body, ''));
  v_id uuid;
begin
  if char_length(v_body) = 0 then
    raise exception 'empty' using errcode = '22023';
  end if;
  if char_length(v_body) > 200 then
    raise exception 'take_too_long' using errcode = '22023';
  end if;
  perform private.check_at_seconds(w.winner_title_id, p_at_seconds);
  if (select count(*) from public.takes
      where author_id = v_me and group_id = w.group_id and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'slow_down' using errcode = '22023';
  end if;
  if p_callout and not exists (
    select 1 from public.callouts where week_id = p_week and profile_id = v_me and answered_take_id is null
  ) then
    raise exception 'no_callout' using errcode = '22023';
  end if;

  insert into public.takes (group_id, week_id, title_id, author_id, body, at_seconds, is_callout_answer)
  values (w.group_id, p_week, w.winner_title_id, v_me, v_body, p_at_seconds, p_callout)
  returning id into v_id;
  perform private.add_attachments(w.group_id, p_week, v_id, null, p_attachments);
  if p_callout then
    update public.callouts set answered_take_id = v_id where week_id = p_week and profile_id = v_me;
  end if;
  return v_id;
end;
$$;

-- Edit a take while nobody has answered it; it locks after the first response (8.9).
create function public.edit_take(p_take uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.takes;
  v_body text := btrim(coalesce(p_body, ''));
begin
  select * into t from public.takes where id = p_take for update;
  if not found or t.author_id <> private.current_profile_id() or t.deleted_at is not null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform private.discuss_week(t.week_id);
  if exists (select 1 from public.take_responses where take_id = p_take)
     or exists (select 1 from public.replies where take_id = p_take) then
    raise exception 'locked' using errcode = '22023';
  end if;
  if char_length(v_body) = 0 or char_length(v_body) > 200 then
    raise exception 'take_too_long' using errcode = '22023';
  end if;
  update public.takes set body = v_body, edited_at = now() where id = p_take;
end;
$$;

-- Delete a take: gone if nobody answered, else it stays as "Deleted by author" (PLAN 3.2).
create function public.delete_take(p_take uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.takes;
begin
  select * into t from public.takes where id = p_take for update;
  if not found or not private.is_member(t.group_id)
     or (t.author_id <> private.current_profile_id() and not private.is_admin(t.group_id)) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  update public.callouts set answered_take_id = null where answered_take_id = p_take;
  if exists (select 1 from public.take_responses where take_id = p_take)
     or exists (select 1 from public.replies where take_id = p_take)
     or exists (select 1 from public.persuasion_credits where take_id = p_take) then
    update public.takes set body = '', at_seconds = null, deleted_at = now() where id = p_take;
    delete from public.attachments where take_id = p_take;
    delete from public.reactions where target_type = 'take' and target_id = p_take;
  else
    delete from public.reactions where target_type = 'take' and target_id = p_take;
    delete from public.takes where id = p_take;
  end if;
end;
$$;

-- Move your slider (8.9). Never on your own take; unsure has no reason; null step removes it.
create function public.respond_take(p_take uuid, p_step integer, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
  t public.takes;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  select * into t from public.takes where id = p_take;
  if not found or t.deleted_at is not null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform private.discuss_week(t.week_id);
  if t.author_id = v_me then
    raise exception 'own_take' using errcode = '22023';
  end if;
  if p_step is null then
    delete from public.take_responses where take_id = p_take and profile_id = v_me;
    return;
  end if;
  if p_step not between -2 and 2 then
    raise exception 'bad_step' using errcode = '22023';
  end if;
  if char_length(v_reason) > 140 then
    raise exception 'reason_too_long' using errcode = '22023';
  end if;
  insert into public.take_responses (take_id, profile_id, group_id, week_id, step, reason)
  values (p_take, v_me, t.group_id, t.week_id, p_step, case when p_step = 0 then null else v_reason end)
  on conflict (take_id, profile_id) do update set
    step = excluded.step, reason = excluded.reason, updated_at = now();
end;
$$;

-- Reply (8.13): two levels under the top reply; deeper replies sit at the deepest level and
-- quote the reply they answer. Mentions must be members of the group.
create function public.post_reply(
  p_take uuid,
  p_body text,
  p_parent uuid default null,
  p_at_seconds integer default null,
  p_mentions uuid[] default '{}',
  p_attachments jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
  t public.takes;
  p public.replies;
  v_body text := btrim(coalesce(p_body, ''));
  v_parent uuid;
  v_quote uuid;
  v_depth smallint := 0;
  v_mentions uuid[];
  v_id uuid;
begin
  select * into t from public.takes where id = p_take;
  if not found or t.deleted_at is not null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform private.discuss_week(t.week_id);
  if char_length(v_body) = 0 then
    raise exception 'empty' using errcode = '22023';
  end if;
  if char_length(v_body) > 2000 then
    raise exception 'reply_too_long' using errcode = '22023';
  end if;
  perform private.check_at_seconds(t.title_id, p_at_seconds);
  if (select count(*) from public.replies
      where author_id = v_me and group_id = t.group_id and created_at > now() - interval '10 minutes') >= 30 then
    raise exception 'slow_down' using errcode = '22023';
  end if;

  if p_parent is not null then
    select * into p from public.replies where id = p_parent and take_id = p_take;
    if not found then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
    if p.depth < 2 then
      v_parent := p.id;
      v_depth := p.depth + 1;
    else
      v_parent := p.parent_id;
      v_depth := 2;
      v_quote := p.id;
    end if;
  end if;

  select coalesce(array_agg(distinct m.profile_id), '{}') into v_mentions
  from public.memberships m
  where m.group_id = t.group_id and m.status = 'active' and m.profile_id = any (coalesce(p_mentions, '{}'))
    and m.profile_id <> v_me;

  insert into public.replies (group_id, week_id, take_id, parent_id, quoted_reply_id, depth, author_id, body, mentions, at_seconds)
  values (t.group_id, t.week_id, p_take, v_parent, v_quote, v_depth, v_me, v_body, v_mentions, p_at_seconds)
  returning id into v_id;
  perform private.add_attachments(t.group_id, t.week_id, null, v_id, p_attachments);
  return v_id;
end;
$$;

-- Edit within 15 minutes, by the author (PLAN 3.2).
create function public.edit_reply(p_reply uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.replies;
  v_body text := btrim(coalesce(p_body, ''));
begin
  select * into r from public.replies where id = p_reply for update;
  if not found or r.author_id <> private.current_profile_id() or r.deleted_at is not null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform private.discuss_week(r.week_id);
  if r.created_at < now() - interval '15 minutes' then
    raise exception 'edit_window' using errcode = '22023';
  end if;
  if char_length(v_body) = 0 or char_length(v_body) > 2000 then
    raise exception 'reply_too_long' using errcode = '22023';
  end if;
  update public.replies set body = v_body, edited_at = now() where id = p_reply;
end;
$$;

create function public.delete_reply(p_reply uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.replies;
begin
  select * into r from public.replies where id = p_reply for update;
  if not found or not private.is_member(r.group_id)
     or (r.author_id <> private.current_profile_id() and not private.is_admin(r.group_id)) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  delete from public.reactions where target_type = 'reply' and target_id = p_reply;
  if exists (select 1 from public.replies where parent_id = p_reply or quoted_reply_id = p_reply)
     or exists (select 1 from public.persuasion_credits where reply_id = p_reply) then
    update public.replies set body = '', at_seconds = null, mentions = '{}', deleted_at = now() where id = p_reply;
    delete from public.attachments where reply_id = p_reply;
  else
    delete from public.replies where id = p_reply;
  end if;
end;
$$;

-- One reaction per person per post, from the set of 6; null clears it (8.13).
create function public.react(p_target_type text, p_target uuid, p_emoji text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
  v_group uuid;
  v_week uuid;
begin
  if p_target_type = 'take' then
    select group_id, week_id into v_group, v_week from public.takes where id = p_target and deleted_at is null;
  elsif p_target_type = 'reply' then
    select group_id, week_id into v_group, v_week from public.replies where id = p_target and deleted_at is null;
  end if;
  if v_week is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform private.discuss_week(v_week);
  if p_emoji is null then
    delete from public.reactions where profile_id = v_me and target_type = p_target_type and target_id = p_target;
    return;
  end if;
  insert into public.reactions (profile_id, target_type, target_id, group_id, week_id, emoji)
  values (v_me, p_target_type, p_target, v_group, v_week, p_emoji)
  on conflict (profile_id, target_type, target_id) do update set emoji = excluded.emoji, created_at = now();
end;
$$;

-- Credit your latest uncredited change of mind this week to a take or a reply (8.12).
create function public.credit_mind_change(p_week uuid, p_take uuid default null, p_reply uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
  w public.weeks := private.discuss_week(p_week);
  v_change uuid;
  v_author uuid;
begin
  if (p_take is null) = (p_reply is null) then
    raise exception 'bad_target' using errcode = '22023';
  end if;
  if p_take is not null then
    select author_id into v_author from public.takes where id = p_take and week_id = p_week and deleted_at is null;
  else
    select author_id into v_author from public.replies where id = p_reply and week_id = p_week and deleted_at is null;
  end if;
  if v_author is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_author = v_me then
    raise exception 'own_post' using errcode = '22023';
  end if;
  select mc.id into v_change
  from public.mind_changes mc
  where mc.week_id = p_week and mc.profile_id = v_me
    and not exists (select 1 from public.persuasion_credits pc where pc.mind_change_id = mc.id)
  order by mc.created_at desc
  limit 1;
  if v_change is null then
    raise exception 'no_change' using errcode = '22023';
  end if;
  insert into public.persuasion_credits (group_id, week_id, mind_change_id, profile_id, credited_profile_id, take_id, reply_id)
  values (w.group_id, p_week, v_change, v_me, v_author, p_take, p_reply);
end;
$$;

-- Share a Making Of link (8.14, 9.5). The same URL on the same title adds you as "also shared by".
-- Returns the link id and whether it merged into an existing card.
create function public.share_link(
  p_group uuid,
  p_title uuid,
  p_url text,
  p_tag text,
  p_note text default null,
  p_spoilers boolean default true,
  p_preview jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
  v_norm text := private.normalize_url(p_url);
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  l public.links;
begin
  if not private.is_member(p_group) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.group_titles where group_id = p_group and title_id = p_title) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if v_norm is null or char_length(p_url) > 2000 then
    raise exception 'bad_url' using errcode = '22023';
  end if;
  if char_length(v_note) > 140 then
    raise exception 'note_too_long' using errcode = '22023';
  end if;
  if p_tag is null or p_tag not in ('interview', 'bts', 'article', 'trivia', 'theory', 'review', 'clip', 'podcast', 'essay') then
    raise exception 'pick_a_tag' using errcode = '22023';
  end if;

  select * into l from public.links where group_id = p_group and title_id = p_title and normalized_url = v_norm for update;
  if found and l.deleted_at is null then
    if l.shared_by <> v_me then
      insert into public.link_sharers (link_id, profile_id, group_id) values (l.id, v_me, p_group)
      on conflict do nothing;
    end if;
    return jsonb_build_object('id', l.id, 'merged', true);
  elsif found then
    delete from public.links where id = l.id;
  end if;

  insert into public.links (group_id, title_id, url, normalized_url, tag, note, contains_spoilers, preview, shared_by)
  values (p_group, p_title, btrim(p_url), v_norm, p_tag, v_note, coalesce(p_spoilers, true),
          coalesce(p_preview, '{}'::jsonb) - 'html', v_me)
  returning * into l;
  return jsonb_build_object('id', l.id, 'merged', false);
end;
$$;

create function public.like_link(p_link uuid, p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
  l public.links;
begin
  select * into l from public.links where id = p_link;
  if not found or not private.link_visible(p_link) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if l.shared_by = v_me then
    raise exception 'own_link' using errcode = '22023';
  end if;
  if p_on then
    insert into public.link_likes (link_id, profile_id, group_id) values (p_link, v_me, l.group_id) on conflict do nothing;
  else
    delete from public.link_likes where link_id = p_link and profile_id = v_me;
  end if;
end;
$$;

-- Admins pin up to 3 links per title (8.14).
create function public.pin_link(p_link uuid, p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  l public.links;
begin
  select * into l from public.links where id = p_link for update;
  if not found or not private.is_admin(l.group_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_on and l.pinned_at is null and (
    select count(*) from public.links
    where group_id = l.group_id and title_id = l.title_id and pinned_at is not null and deleted_at is null
  ) >= 3 then
    raise exception 'three_pins' using errcode = '22023';
  end if;
  update public.links set pinned_at = case when p_on then coalesce(pinned_at, now()) end where id = p_link;
end;
$$;

create function public.delete_link(p_link uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  l public.links;
begin
  select * into l from public.links where id = p_link for update;
  if not found or not private.is_member(l.group_id)
     or (l.shared_by <> private.current_profile_id() and not private.is_admin(l.group_id)) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  delete from public.links where id = p_link;
end;
$$;

-- How many spoiler links wait for someone who has not watched (9.5 step 5): a count only.
create function public.spoiler_link_count(p_group uuid, p_title uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case when private.is_member(p_group) then (
    select count(*)::integer from public.links l
    where l.group_id = p_group and l.title_id = p_title and l.deleted_at is null and l.hidden_at is null
      and not private.link_visible(l.id)
  ) else 0 end;
$$;

-- Persuasion points per member in a group (8.12): credited changes of mind.
create function public.persuasion_points(p_group uuid)
returns table (profile_id uuid, points integer)
language sql
stable
security definer
set search_path = ''
as $$
  select pc.credited_profile_id, count(*)::integer
  from public.persuasion_credits pc
  where pc.group_id = p_group and private.is_member(p_group)
  group by pc.credited_profile_id;
$$;

revoke execute on function private.discuss_week(uuid), private.add_attachments(uuid, uuid, uuid, uuid, jsonb)
  from authenticated, anon, public;
grant execute on function public.post_take(uuid, text, integer, jsonb, boolean), public.edit_take(uuid, text),
  public.delete_take(uuid), public.respond_take(uuid, integer, text),
  public.post_reply(uuid, text, uuid, integer, uuid[], jsonb), public.edit_reply(uuid, text), public.delete_reply(uuid),
  public.react(text, uuid, text), public.credit_mind_change(uuid, uuid, uuid),
  public.share_link(uuid, uuid, text, text, text, boolean, jsonb), public.like_link(uuid, boolean),
  public.pin_link(uuid, boolean), public.delete_link(uuid), public.spoiler_link_count(uuid, uuid),
  public.persuasion_points(uuid)
  to authenticated;
revoke execute on function public.post_take(uuid, text, integer, jsonb, boolean), public.edit_take(uuid, text),
  public.delete_take(uuid), public.respond_take(uuid, integer, text),
  public.post_reply(uuid, text, uuid, integer, uuid[], jsonb), public.edit_reply(uuid, text), public.delete_reply(uuid),
  public.react(text, uuid, text), public.credit_mind_change(uuid, uuid, uuid),
  public.share_link(uuid, uuid, text, text, text, boolean, jsonb), public.like_link(uuid, boolean),
  public.pin_link(uuid, boolean), public.delete_link(uuid), public.spoiler_link_count(uuid, uuid),
  public.persuasion_points(uuid)
  from anon, public;
-- ===== supabase/migrations/20261206000700_simple_flow.sql =====
-- The simple flow (D76 to D84). One film a week, chosen by whoever's turn it is; everyone
-- watches it whenever they can and rates it, and ratings show straight away. Replaces the
-- sealed picks, the vote, the sealed ratings and the reveal from Phase 3.
--
--   Recommend  anyone adds a film: "I've seen it" (stars, why watch it, my thoughts) or
--              "I want to see it".
--   Choose     members take turns; the chooser picks any film. Admins can choose instead.
--   Watch      whenever: no deadline, older films stay open.
--   Rate       stars and thoughts any time. Stars show to the group at once; thoughts (which
--              may have spoilers) and the Discussion open once you have watched it.
--
-- Existing groups carry over: picks and votes go, chosen films stay, reviews become thoughts.

-- ---------------------------------------------------------------------------
-- Weeks: choosing, then watching (or skipped)
-- ---------------------------------------------------------------------------

alter table public.weeks
  add column chooser_id uuid references public.profiles (id) on delete set null,
  add column chosen_by uuid references public.profiles (id) on delete set null,
  add column chosen_at timestamptz;

alter table public.weeks drop constraint weeks_status_check;
alter table public.weeks drop constraint weeks_check;
alter table public.weeks drop constraint weeks_winner_method_check;
alter table public.weeks drop constraint weeks_skip_reason_check;
drop index if exists public.weeks_open_idx;

-- Weeks that already have a film: whoever picked it chose it.
update public.weeks w set
  chosen_by = p.profile_id,
  chooser_id = p.profile_id,
  chosen_at = coalesce(w.vote_closed_at, w.shortlist_revealed_at, w.week_start_at)
from public.picks p
where p.id = w.winner_pick_id;
update public.weeks set chosen_at = coalesce(chosen_at, vote_closed_at, week_start_at)
where winner_title_id is not null;
update public.weeks set status = 'watching', ended_at = null where status = 'revealed';
-- A chosen film nobody rated in time is simply still being watched; an admin skip drops it.
update public.weeks set status = 'watching', skip_reason = null, ended_at = null
where status = 'skipped' and skip_reason = 'nobody_rated';
update public.weeks set winner_title_id = null, winner_method = null where status = 'skipped';
update public.weeks set winner_method = 'turn' where winner_method in ('vote', 'only_pick');

-- A week still at picks or the vote becomes a week waiting for its chooser (set below).
update public.weeks set status = 'choosing', winner_title_id = null, winner_method = null
where status in ('picks', 'voting');

alter table public.weeks add constraint weeks_status_check check (status in ('choosing', 'watching', 'skipped'));
alter table public.weeks add constraint weeks_winner_method_check check (winner_method in ('turn', 'admin'));
alter table public.weeks add constraint weeks_skip_reason_check
  check (skip_reason in ('no_choice', 'admin', 'no_picks', 'nobody_rated'));
alter table public.weeks add constraint weeks_chosen_check
  check ((status = 'watching') = (winner_title_id is not null));
create index weeks_choosing_idx on public.weeks (status) where status = 'choosing';

-- ---------------------------------------------------------------------------
-- Thoughts: what a member thinks of a film, in this group. May have spoilers.
-- ---------------------------------------------------------------------------

create table public.thoughts (
  group_id uuid not null references public.groups (id) on delete cascade,
  title_id uuid not null references public.titles (id),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (group_id, title_id, profile_id)
);

insert into public.thoughts (group_id, title_id, profile_id, body, created_at, updated_at)
select distinct on (r.group_id, r.title_id, r.profile_id) r.group_id, r.title_id, r.profile_id, r.body, r.created_at, r.updated_at
from public.reviews r
where nullif(btrim(r.body), '') is not null
order by r.group_id, r.title_id, r.profile_id, r.updated_at desc;

-- "Why watch it" is spoiler-free and a little longer than the old 140-character pitch.
alter table public.wishlist_items drop constraint wishlist_items_pitch_check;
alter table public.wishlist_items add constraint wishlist_items_pitch_check check (char_length(pitch) <= 280);

-- ---------------------------------------------------------------------------
-- Out with the old engine
-- ---------------------------------------------------------------------------

select cron.unschedule('movie-club-tick') where exists (select 1 from cron.job where jobname = 'movie-club-tick');

drop table public.votes;
drop table public.pick_upvotes;
drop table public.picks cascade;
drop table public.week_members;
drop table public.reveal_entries;
drop table public.reviews;
drop table public.me_toos;

drop function if exists public.make_pick(uuid, uuid, text, text);
drop function if exists public.withdraw_pick(uuid);
drop function if exists public.set_upvote(uuid, boolean);
drop function if exists public.cast_vote(uuid, jsonb);
drop function if exists public.rate_title(uuid, numeric, text, jsonb);
drop function if exists public.skip_rating(uuid, boolean);
drop function if exists public.dismiss_callout(uuid);
drop function if exists public.override_winner(uuid, uuid);
drop function if exists public.admin_skip_week(uuid);
drop function if exists public.week_progress(uuid);
drop function if exists public.week_verdict(uuid);
drop function if exists public.history_weeks(uuid);
drop function if exists public.set_me_too(uuid, boolean);
drop function if exists public.add_to_wishlist(uuid, uuid, text, text, text);
drop function if exists private.picks_open(uuid);
drop function if exists private.votes_open(uuid);
drop function if exists private.choose_winner(jsonb);
drop function if exists private.outliers(jsonb, text);
drop function if exists private.return_to_wishlist(uuid, uuid, uuid, text, boolean, timestamptz);
drop function if exists private.set_winner(uuid, uuid, text, jsonb, timestamptz);
drop function if exists private.close_picks(uuid, timestamptz);
drop function if exists private.ballot_options(uuid, uuid);
drop function if exists private.close_vote(uuid, timestamptz);
drop function if exists private.maybe_reveal(uuid, timestamptz);
drop function if exists private.step_week(uuid, timestamptz);
drop function if exists private.local_deadline(text, timestamp, integer);


alter table public.weeks
  drop column size_preset,
  drop column pick_mode,
  drop column vote_mode,
  drop column reveal_rule,
  drop column picks_close_at,
  drop column vote_close_at,
  drop column reveal_at,
  drop column picks_extended,
  drop column reveal_extended,
  drop column shortlist_revealed_at,
  drop column vote_closed_at,
  drop column revealed_at,
  drop column winner_pick_id,
  drop column tiebreak;

alter table public.wishlist_items drop column lost_votes, drop column last_lost_at;

-- ---------------------------------------------------------------------------
-- Who sees what
-- ---------------------------------------------------------------------------

-- Stars are not spoilers: a member's star score shows to anyone who shares a group with them
-- that has the film (recommended or chosen).
create or replace function private.rating_visible(p_owner uuid, p_title uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.group_titles gt
    join public.memberships m on m.group_id = gt.group_id and m.profile_id = p_owner and m.status = 'active'
    where gt.title_id = p_title and private.is_member(gt.group_id)
  );
$$;

-- Who has watched a film shows the same way (the faces on Home and in the book).
create or replace function private.watch_visible(p_owner uuid, p_title uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.rating_visible(p_owner, p_title);
$$;

-- The spoiler gate for a chosen film: a member who has watched it.
create or replace function private.verdict_open(p_week uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.weeks w
    where w.id = p_week
      and w.winner_title_id is not null
      and private.is_member(w.group_id)
      and private.has_watched(w.winner_title_id)
  );
$$;

-- The Discussion opens once you have watched the film. No rating needed, nothing sealed.
create or replace function private.can_discuss(p_week uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.verdict_open(p_week);
$$;

create or replace function private.group_watched(p_group uuid, p_title uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.weeks
    where group_id = p_group and winner_title_id = p_title and status = 'watching'
  );
$$;

alter table public.thoughts enable row level security;
create policy thoughts_select on public.thoughts for select to authenticated
  using (
    profile_id = private.current_profile_id()
    or (private.is_member(group_id) and private.has_watched(title_id))
  );
revoke all on public.thoughts from anon;
revoke insert, update, delete on public.thoughts from authenticated;
grant select on public.thoughts to authenticated;

-- ---------------------------------------------------------------------------
-- Taking turns
-- ---------------------------------------------------------------------------

-- Whose turn is next: whoever has waited longest for one, then the longest-serving member.
create function private.next_chooser(p_group uuid, p_not uuid default null)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.profile_id
  from public.memberships m
  where m.group_id = p_group and m.status = 'active' and m.profile_id is distinct from p_not
  order by m.last_pick_turn_at nulls first, m.joined_at, m.profile_id
  limit 1;
$$;

create function private.give_turn(p_week uuid, p_to uuid, p_now timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_group uuid;
begin
  update public.weeks set chooser_id = p_to where id = p_week returning group_id into v_group;
  update public.memberships set last_pick_turn_at = p_now where group_id = v_group and profile_id = p_to;
end;
$$;

-- Weeks carried over without a chooser get one now.
do $$
declare
  w record;
begin
  for w in select id, group_id from public.weeks where status = 'choosing' order by created_at loop
    perform private.give_turn(w.id, private.next_chooser(w.group_id), now());
  end loop;
end;
$$;

-- Start the next week when it is due: straight away for a new group, then on each week-start
-- day. A week nobody chose a film for by then is skipped; the turn has already moved on.
-- A film still being watched never holds up the next week. Safe to run any number of times.
create or replace function private.ensure_week(p_group uuid, p_now timestamptz default now())
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  g public.groups;
  v_prev public.weeks;
  v_has_prev boolean;
  v_base_at timestamptz;
  v_chooser uuid;
  v_week uuid;
begin
  select * into g from public.groups where id = p_group for update;
  if not found or g.deleted_at is not null or g.paused then
    return null;
  end if;
  v_base_at := private.local_week_start(g.timezone, g.week_start_dow, g.week_start_time, p_now) at time zone g.timezone;

  select * into v_prev from public.weeks where group_id = p_group order by number desc limit 1;
  v_has_prev := found;
  if v_has_prev then
    if v_base_at <= v_prev.scheduled_start then
      return null;
    end if;
    if v_prev.status = 'choosing' then
      update public.weeks set status = 'skipped', skip_reason = 'no_choice', ended_at = p_now where id = v_prev.id;
    end if;
  end if;

  v_chooser := private.next_chooser(p_group);
  if v_chooser is null then
    return null;
  end if;
  insert into public.weeks (group_id, number, status, scheduled_start, week_start_at)
  values (p_group, case when v_has_prev then v_prev.number + 1 else 1 end, 'choosing', v_base_at, p_now)
  returning id into v_week;
  perform private.give_turn(v_week, v_chooser, p_now);
  return v_week;
end;
$$;

-- Run by pg_cron every minute. A chooser who left hands the turn on; then new weeks start.
create or replace function private.tick(p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w record;
  v_id uuid;
begin
  for w in
    select wk.id, wk.group_id, wk.chooser_id from public.weeks wk
    where wk.status = 'choosing'
      and not exists (
        select 1 from public.memberships m
        where m.group_id = wk.group_id and m.profile_id = wk.chooser_id and m.status = 'active'
      )
  loop
    perform private.give_turn(w.id, private.next_chooser(w.group_id, w.chooser_id), p_now);
  end loop;
  for v_id in select id from public.groups where deleted_at is null and not paused loop
    perform private.ensure_week(v_id, p_now);
  end loop;
end;
$$;

select cron.schedule('movie-club-tick', '* * * * *', 'select private.tick()');

-- ---------------------------------------------------------------------------
-- Rating: one place that saves stars, thoughts and a change of mind
-- ---------------------------------------------------------------------------

-- p_thoughts null leaves your thoughts as they are; an empty string clears them.
create function private.save_rating(p_me uuid, p_group uuid, p_title uuid, p_score numeric, p_thoughts text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old numeric;
  v_body text := btrim(p_thoughts);
begin
  if p_score is null or p_score < 0.5 or p_score > 5 or p_score * 2 <> trunc(p_score * 2) then
    raise exception 'bad_score' using errcode = '22023';
  end if;
  if char_length(v_body) > 5000 then
    raise exception 'thoughts_too_long' using errcode = '22023';
  end if;

  insert into public.watch_log (profile_id, title_id, via_group_id) values (p_me, p_title, p_group)
  on conflict do nothing;

  select score into v_old from public.ratings where profile_id = p_me and title_id = p_title;
  insert into public.ratings (profile_id, title_id, score) values (p_me, p_title, p_score)
  on conflict (profile_id, title_id) do update set score = excluded.score, updated_at = now();
  if v_old is distinct from p_score then
    insert into public.rating_versions (profile_id, title_id, score) values (p_me, p_title, p_score);
  end if;

  if v_body = '' then
    delete from public.thoughts where group_id = p_group and title_id = p_title and profile_id = p_me;
  elsif v_body is not null then
    insert into public.thoughts (group_id, title_id, profile_id, body) values (p_group, p_title, p_me, v_body)
    on conflict (group_id, title_id, profile_id) do update set body = excluded.body, updated_at = now();
  end if;

  -- A changed score is "changed my mind" in each of your groups that chose this film, so the
  -- take that did it can be credited in the Discussion.
  if v_old is not null and v_old <> p_score then
    insert into public.mind_changes (group_id, week_id, profile_id, from_score, to_score)
    select w.group_id, w.id, p_me, v_old, p_score
    from public.weeks w
    join public.memberships m on m.group_id = w.group_id and m.profile_id = p_me and m.status = 'active'
    where w.winner_title_id = p_title and w.status = 'watching';
  end if;
end;
$$;

revoke execute on function private.next_chooser(uuid, uuid), private.give_turn(uuid, uuid, timestamptz),
  private.save_rating(uuid, uuid, uuid, numeric, text), private.ensure_week(uuid, timestamptz),
  private.tick(timestamptz), private.local_week_start(text, smallint, time, timestamptz)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------

-- Recommend a film (step 1). With p_score you have seen it: your stars and thoughts are saved
-- too, and the card shows them. Without it you want to see it. A film already recommended is
-- not added twice; your stars still save, and you hear who recommended it.
create function public.recommend(
  p_group uuid,
  p_title uuid,
  p_why text default null,
  p_score numeric default null,
  p_thoughts text default null,
  p_spine_color text default null,
  p_logo_tone text default 'auto'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
  v_existing public.wishlist_items;
  v_item uuid;
  v_why text := nullif(btrim(coalesce(p_why, '')), '');
begin
  if not private.is_member(p_group) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;
  if not exists (select 1 from public.titles where id = p_title) then
    raise exception 'no_such_title' using errcode = '22023';
  end if;
  if char_length(v_why) > 280 then
    raise exception 'why_too_long' using errcode = '22023';
  end if;
  if p_spine_color is not null and p_spine_color !~ '^#[0-9a-f]{6}$' then
    p_spine_color := null;
  end if;
  if p_logo_tone is null or p_logo_tone not in ('auto', 'light', 'dark') then
    p_logo_tone := 'auto';
  end if;

  insert into public.group_titles (group_id, title_id, recommended_by, spine_color, logo_tone)
  values (p_group, p_title, v_me, p_spine_color, p_logo_tone)
  on conflict (group_id, title_id) do update
    set spine_color = coalesce(public.group_titles.spine_color, excluded.spine_color);

  if p_score is not null then
    perform private.save_rating(v_me, p_group, p_title, p_score, p_thoughts);
  end if;

  select * into v_existing from public.wishlist_items
  where group_id = p_group and title_id = p_title and removed_at is null;
  if found then
    return jsonb_build_object(
      'status', 'duplicate',
      'item_id', v_existing.id,
      'added_by', (select display_name from public.profiles where id = v_existing.added_by),
      'rated', p_score is not null
    );
  end if;

  insert into public.wishlist_items (group_id, title_id, added_by, pitch)
  values (p_group, p_title, v_me, v_why)
  returning id into v_item;

  insert into public.activity (group_id, actor_id, kind, payload)
  values (p_group, v_me, 'wishlist_add', jsonb_build_object('item_id', v_item, 'title_id', p_title, 'pitch', v_why));

  return jsonb_build_object('status', 'ok', 'item_id', v_item);
end;
$$;

-- Change your own "why watch it".
create function public.edit_recommendation(p_item uuid, p_why text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_why text := nullif(btrim(coalesce(p_why, '')), '');
begin
  if char_length(v_why) > 280 then
    raise exception 'why_too_long' using errcode = '22023';
  end if;
  update public.wishlist_items set pitch = v_why
  where id = p_item and added_by = private.current_profile_id() and removed_at is null;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
end;
$$;

-- Rate a film in this group (step 4): stars, and your thoughts if you like. Any time, as
-- often as you like; it shows to the group straight away.
create function public.rate_film(p_group uuid, p_title uuid, p_score numeric, p_thoughts text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_member(p_group)
     or not exists (select 1 from public.group_titles where group_id = p_group and title_id = p_title) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform private.save_rating(private.current_profile_id(), p_group, p_title, p_score, p_thoughts);
end;
$$;

-- Choose this week's film (step 2): the member whose turn it is, or an admin.
create function public.choose_film(p_week uuid, p_title uuid, p_spine_color text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
  w public.weeks := private.week_for_member(p_week);
begin
  if w.status <> 'choosing' then
    raise exception 'already_chosen' using errcode = '22023';
  end if;
  if w.chooser_id is distinct from v_me and not private.is_admin(w.group_id) then
    raise exception 'not_your_turn' using errcode = '42501';
  end if;
  if not exists (select 1 from public.titles where id = p_title) then
    raise exception 'no_such_title' using errcode = '22023';
  end if;
  if private.group_watched(w.group_id, p_title)
     and not (select allow_rewatches from public.groups where id = w.group_id) then
    raise exception 'already_watched' using errcode = '22023';
  end if;
  if p_spine_color is not null and p_spine_color !~ '^#[0-9a-f]{6}$' then
    p_spine_color := null;
  end if;

  insert into public.group_titles (group_id, title_id, recommended_by, spine_color)
  values (w.group_id, p_title, v_me, p_spine_color)
  on conflict (group_id, title_id) do update
    set spine_color = coalesce(public.group_titles.spine_color, excluded.spine_color);

  update public.weeks set
    status = 'watching',
    winner_title_id = p_title,
    chosen_by = v_me,
    chosen_at = now(),
    winner_method = case when v_me = w.chooser_id then 'turn' else 'admin' end
  where id = p_week;

  -- It leaves Recommendations: it is the film now.
  update public.wishlist_items set removed_at = now(), removed_by = v_me
  where group_id = w.group_id and title_id = p_title and removed_at is null;

  insert into public.activity (group_id, actor_id, kind, payload)
  values (w.group_id, v_me, 'week_winner', jsonb_build_object(
    'week_id', p_week, 'number', w.number, 'title_id', p_title,
    'method', case when v_me = w.chooser_id then 'turn' else 'admin' end));
end;
$$;

-- Not this week: the chooser (or an admin) hands the turn to the next person.
create function public.pass_turn(p_week uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
  w public.weeks := private.week_for_member(p_week);
  v_next uuid;
begin
  if w.status <> 'choosing' then
    raise exception 'already_chosen' using errcode = '22023';
  end if;
  if w.chooser_id is distinct from v_me and not private.is_admin(w.group_id) then
    raise exception 'not_your_turn' using errcode = '42501';
  end if;
  v_next := private.next_chooser(w.group_id, w.chooser_id);
  if v_next is null then
    raise exception 'nobody_else' using errcode = '22023';
  end if;
  perform private.give_turn(p_week, v_next, now());
  return v_next;
end;
$$;

-- Admins can skip a week nobody has chosen for; the turn has moved on already.
create function public.admin_skip_week(p_week uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.weeks := private.week_for_member(p_week);
begin
  if not private.is_admin(w.group_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if w.status <> 'choosing' then
    raise exception 'not_open' using errcode = '22023';
  end if;
  update public.weeks set status = 'skipped', skip_reason = 'admin', ended_at = now() where id = p_week;
end;
$$;

-- Start the week now if it is due, rather than waiting up to a minute for the clock. Safe to
-- call any time; it only does what the clock would do.
create function public.catch_up(p_group uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_member(p_group) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  perform private.ensure_week(p_group, now());
end;
$$;

-- Who in the group has watched a film, and their stars (stars are never sealed).
create function public.film_progress(p_group uuid, p_title uuid)
returns table (profile_id uuid, watched boolean, score numeric)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_member(p_group)
     or not exists (select 1 from public.group_titles where group_id = p_group and title_id = p_title) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return query
  select m.profile_id,
    exists (select 1 from public.watch_log l where l.profile_id = m.profile_id and l.title_id = p_title),
    (select r.score from public.ratings r where r.profile_id = m.profile_id and r.title_id = p_title)
  from public.memberships m
  where m.group_id = p_group and m.status = 'active'
  order by m.joined_at;
end;
$$;

-- The History shelf: every week with its film (or why it was skipped), newest first.
create function public.history_weeks(p_group uuid)
returns table (
  week_id uuid, number integer, status text, skip_reason text, chosen_at timestamptz,
  ended_at timestamptz, title_id uuid, chooser_id uuid, chosen_by uuid, winner_method text,
  recommended_by uuid, average numeric, ratings integer, watched boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_member(p_group) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return query
  select w.id, w.number, w.status, w.skip_reason, w.chosen_at, w.ended_at, w.winner_title_id,
    w.chooser_id, w.chosen_by, w.winner_method,
    (select gt.recommended_by from public.group_titles gt where gt.group_id = w.group_id and gt.title_id = w.winner_title_id),
    (select round(avg(r.score), 1) from public.ratings r
      join public.memberships m on m.group_id = w.group_id and m.profile_id = r.profile_id and m.status = 'active'
      where r.title_id = w.winner_title_id),
    (select count(*)::int from public.ratings r
      join public.memberships m on m.group_id = w.group_id and m.profile_id = r.profile_id and m.status = 'active'
      where r.title_id = w.winner_title_id),
    w.winner_title_id is not null and private.has_watched(w.winner_title_id)
  from public.weeks w
  where w.group_id = p_group and w.status in ('watching', 'skipped')
  order by w.number desc;
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.recommend(uuid, uuid, text, numeric, text, text, text)', 'public.edit_recommendation(uuid, text)',
    'public.rate_film(uuid, uuid, numeric, text)', 'public.choose_film(uuid, uuid, text)',
    'public.pass_turn(uuid)', 'public.admin_skip_week(uuid)', 'public.catch_up(uuid)',
    'public.film_progress(uuid, uuid)', 'public.history_weeks(uuid)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;

-- Every group gets its first week straight away.
select private.tick();
