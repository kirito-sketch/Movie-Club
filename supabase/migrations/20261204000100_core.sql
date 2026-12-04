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
