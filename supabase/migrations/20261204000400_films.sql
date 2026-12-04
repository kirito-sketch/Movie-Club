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
