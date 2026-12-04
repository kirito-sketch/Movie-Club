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
