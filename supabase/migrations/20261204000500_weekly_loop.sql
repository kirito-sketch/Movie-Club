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
