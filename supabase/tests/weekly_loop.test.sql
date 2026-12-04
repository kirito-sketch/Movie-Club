-- Phase 3: the weekly loop. Pure rules (tiebreaks, call-outs, deadlines), then a full Small
-- week through the engine, sealing at each step, an extension, a fill, a skip and a cascade,
-- and a Large group's star vote (PRD 6, 8.3 to 8.8, 8.11, 8.12, 8.19).
begin;
\ir _fixtures.psql
select plan(102);

-- Two more people for a group of four.
insert into auth.users (id, aud, role, is_anonymous) values
  ('f0000000-0000-0000-0000-00000000000f', 'authenticated', 'authenticated', true);
insert into public.profiles (id, display_name) values
  ('e1000000-0000-0000-0000-00000000000e', 'Erin'),
  ('f1000000-0000-0000-0000-00000000000f', 'Frank');
insert into public.profile_sessions (auth_uid, profile_id) values
  ('e0000000-0000-0000-0000-00000000000e', 'e1000000-0000-0000-0000-00000000000e'),
  ('f0000000-0000-0000-0000-00000000000f', 'f1000000-0000-0000-0000-00000000000f');
insert into public.memberships (group_id, profile_id, role) values
  ('aa000000-0000-0000-0000-0000000000aa', 'e1000000-0000-0000-0000-00000000000e', 'member'),
  ('aa000000-0000-0000-0000-0000000000aa', 'f1000000-0000-0000-0000-00000000000f', 'member');
update public.groups set created_at = '2027-02-24' where id = 'aa000000-0000-0000-0000-0000000000aa';
-- Group B stays out of the way of the engine in these tests.
update public.groups set paused = true where id = 'bb000000-0000-0000-0000-0000000000bb';

insert into public.titles (id, tmdb_id, title, year) values
  ('7b000000-0000-0000-0000-000000000001', 910001, 'The Dark Knight', 2008),
  ('7b000000-0000-0000-0000-000000000002', 910002, 'Interstellar', 2014),
  ('7b000000-0000-0000-0000-000000000003', 910003, 'Parasite', 2019),
  ('7b000000-0000-0000-0000-000000000004', 910004, 'Heat', 1995);

create function tests.wk(p_n integer) returns uuid language sql as $$
  select id from public.weeks where group_id = 'aa000000-0000-0000-0000-0000000000aa' and number = p_n;
$$;
create function tests.pick_of(p_week uuid, p_title text) returns uuid language sql security definer as $$
  select id from public.picks where week_id = p_week and title_id = ('7b000000-0000-0000-0000-00000000000' || p_title)::uuid;
$$;
grant execute on all functions in schema tests to authenticated;

-- Pure rules: tiebreaks (8.5, 8.19) ----------------------------------------------------------
select is(private.choose_winner('[{"pick_id":"p1","points":5,"t1":0,"me_too":0,"waited":0,"draw":"b"},
  {"pick_id":"p2","points":4,"t1":3,"me_too":9,"waited":9,"draw":"a"}]') ->> 'winner', 'p1', 'most points wins');
select is(private.choose_winner('[{"pick_id":"p1","points":4,"t1":1,"me_too":5,"waited":0,"draw":"b"},
  {"pick_id":"p2","points":4,"t1":2,"me_too":0,"waited":0,"draw":"c"}]') ->> 'decided_by', 't1',
  'a points tie goes to more first places (or more members giving stars)');
select is(private.choose_winner('[{"pick_id":"p1","points":4,"t1":1,"me_too":1,"waited":0,"draw":"b"},
  {"pick_id":"p2","points":4,"t1":1,"me_too":2,"waited":0,"draw":"c"}]') ->> 'winner', 'p2', 'then more Me too');
select is(private.choose_winner('[{"pick_id":"p1","points":4,"t1":1,"me_too":1,"waited":100,"draw":"b"},
  {"pick_id":"p2","points":4,"t1":1,"me_too":1,"waited":999999999999,"draw":"c"},
  {"pick_id":"p3","points":4,"t1":1,"me_too":1,"waited":-1,"draw":"a"}]') ->> 'winner', 'p2',
  'then the recommender who waited longest (never won beats won; a fill comes last)');
select is(private.choose_winner('[{"pick_id":"p1","points":4,"t1":1,"me_too":1,"waited":5,"draw":"b"},
  {"pick_id":"p2","points":4,"t1":1,"me_too":1,"waited":5,"draw":"a"}]') - 'candidates',
  '{"winner":"p2","decided_by":"draw","tied":["p1","p2"]}'::jsonb, 'then a draw everyone can see');

-- Pure rules: call-outs (8.11) --------------------------------------------------------------------
select is((select array_agg(profile_id::text order by profile_id) from private.outliers(
  '[{"profile_id":"00000000-0000-0000-0000-000000000001","score":4.5},{"profile_id":"00000000-0000-0000-0000-000000000002","score":2},
    {"profile_id":"00000000-0000-0000-0000-000000000003","score":2.5}]', 'small')),
  array['00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002'],
  'call-outs use the average of everyone else, and 1.5 exactly counts');
select is((select others_average from private.outliers(
  '[{"profile_id":"00000000-0000-0000-0000-000000000001","score":4.5},{"profile_id":"00000000-0000-0000-0000-000000000002","score":2},
    {"profile_id":"00000000-0000-0000-0000-000000000003","score":2.5}]', 'small') where profile_id = '00000000-0000-0000-0000-000000000001'),
  2.25, 'the average shown leaves the member out');
select is((select count(*)::int from private.outliers((select jsonb_agg(jsonb_build_object(
  'profile_id', format('00000000-0000-0000-0000-%s', lpad(i::text, 12, '0')), 'score', case when i <= 4 then 5 else 1 end))
  from generate_series(1, 8) i), 'small')), 8, 'Small groups call out everyone far from the rest');
select is((select count(*)::int from private.outliers((select jsonb_agg(jsonb_build_object(
  'profile_id', format('00000000-0000-0000-0000-%s', lpad(i::text, 12, '0')), 'score', case when i <= 4 then 5 else 1 end))
  from generate_series(1, 8) i), 'medium')), 3, 'Medium and Large groups call out only the 3 furthest');

-- Pure rules: deadlines keep the local clock across daylight saving (8.19) -------------------------
select is(private.local_deadline('America/New_York', '2027-03-06 00:00', 2700), '2027-03-07 21:00-05'::timestamptz,
  'Sunday 21:00 before the clocks change');
select is(private.local_deadline('America/New_York', '2027-03-13 00:00', 2700), '2027-03-14 21:00-04'::timestamptz,
  'and still 21:00 local after they change');
select is(private.local_week_start('Asia/Kolkata', 1::smallint, '00:00', '2027-03-03 10:00+05:30'), '2027-03-01 00:00'::timestamp,
  'the week start is the last Monday 00:00 in the group''s clock');

-- The engine is not for members ------------------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-00000000000a');
select throws_ok($$select private.tick('2030-01-01')$$, '42501', null, 'members cannot run the clock');
select tests.logout();

-- Week 1 starts -------------------------------------------------------------------------------------------
select private.tick('2027-02-28 23:00+05:30');
select is((select count(*)::int from public.weeks where group_id = 'aa000000-0000-0000-0000-0000000000aa'), 0,
  'a group made mid-week waits for the next week-start day');
select private.tick('2027-03-01 10:00+05:30');
select private.tick('2027-03-01 10:01+05:30');
select is((select number from public.weeks where group_id = 'aa000000-0000-0000-0000-0000000000aa'), 1,
  'the first week starts on the first week-start day after the group was made');
select is((select count(*)::int from public.weeks where group_id = 'aa000000-0000-0000-0000-0000000000aa'), 1,
  'running the clock again changes nothing');
select is((select picks_close_at from public.weeks where id = tests.wk(1)), '2027-03-02 21:00+05:30'::timestamptz,
  'picks close on the group''s schedule');
select is((select count(*)::int from public.week_members where week_id = tests.wk(1) and expected_picker), 4,
  'in a Small group everyone is expected to pick');
select is((select count(*)::int from public.weeks where group_id = 'bb000000-0000-0000-0000-0000000000bb'), 0,
  'a paused group gets no week');

-- Picks are sealed (8.4) -------------------------------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-00000000000a');
select lives_ok($$select public.make_pick(tests.wk(1), '7b000000-0000-0000-0000-000000000001', 'Watch it loud')$$, 'Alice picks');
select tests.login('b0000000-0000-0000-0000-00000000000b');
select is((select count(*)::int from public.picks), 0, 'Bob cannot see Alice''s pick');
select lives_ok($$select public.make_pick(tests.wk(1), '7b000000-0000-0000-0000-000000000004')$$, 'Bob picks Heat');
select lives_ok($$select public.make_pick(tests.wk(1), '7b000000-0000-0000-0000-000000000001')$$, 'then changes to the same film as Alice');
select is((select count(*)::int from public.picks), 1, 'Bob sees only his own pick');
select throws_ok($$select public.make_pick(tests.wk(1), '7b000000-0000-0000-0000-000000000002', repeat('x', 141))$$,
  '22023', 'pitch_too_long', 'pitches are 140 characters at most');
select tests.login('c0000000-0000-0000-0000-00000000000c');
select throws_ok($$select public.make_pick(tests.wk(1), '7b000000-0000-0000-0000-000000000002')$$, 'P0002', null,
  'another group cannot pick');
select is((select count(*)::int from public.weeks), 0, 'and cannot see the week');
select tests.login('e0000000-0000-0000-0000-00000000000e');
select lives_ok($$select public.make_pick(tests.wk(1), '7b000000-0000-0000-0000-000000000002')$$, 'Erin picks Interstellar');
select is((select status from public.weeks where id = tests.wk(1)), 'picks', 'picks stay open while someone has not picked');
select tests.login('f0000000-0000-0000-0000-00000000000f');
select lives_ok($$select public.make_pick(tests.wk(1), '7b000000-0000-0000-0000-000000000003')$$, 'Frank picks Parasite');

-- The shortlist reveal ---------------------------------------------------------------------------------
select is((select status from public.weeks where id = tests.wk(1)), 'voting', 'picks close early once everyone has picked (Small)');
select is((select count(*)::int from public.picks), 3, 'now everyone sees the shortlist, with the double pick merged');
select is((select also_picked_by from public.picks where title_id = '7b000000-0000-0000-0000-000000000001'),
  array['b1000000-0000-0000-0000-00000000000b'::uuid], 'Bob is shown as having picked it too');
select ok((select count(*) = 3 from public.group_titles where group_id = 'aa000000-0000-0000-0000-0000000000aa'
  and title_id::text like '7b000000%'), 'each shortlisted film gets the group''s book');

-- Voting (8.5) -----------------------------------------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-00000000000a');
select throws_ok(format($$select public.cast_vote(tests.wk(1), '["%s","%s"]')$$, tests.pick_of(tests.wk(1), '1'), tests.pick_of(tests.wk(1), '2')),
  '22023', 'rank_every_pick', 'nobody can rank their own pick');
select throws_ok(format($$select public.cast_vote(tests.wk(1), '["%s"]')$$, tests.pick_of(tests.wk(1), '3')),
  '22023', 'rank_every_pick', 'a ballot ranks every other pick');
select lives_ok(format($$select public.cast_vote(tests.wk(1), '["%s","%s"]')$$, tests.pick_of(tests.wk(1), '3'), tests.pick_of(tests.wk(1), '2')),
  'Alice ranks Parasite, then Interstellar');
select tests.login('f0000000-0000-0000-0000-00000000000f');
select lives_ok(format($$select public.cast_vote(tests.wk(1), '["%s","%s"]')$$, tests.pick_of(tests.wk(1), '2'), tests.pick_of(tests.wk(1), '1')),
  'Frank votes');
select tests.login('b0000000-0000-0000-0000-00000000000b');
select is((select count(*)::int from public.votes), 0, 'votes are sealed until the vote closes');
select throws_ok(format($$select public.cast_vote(tests.wk(1), '["%s","%s"]')$$, tests.pick_of(tests.wk(1), '1'), tests.pick_of(tests.wk(1), '3')),
  '22023', 'rank_every_pick', 'a double pick is your own pick too');
select lives_ok(format($$select public.cast_vote(tests.wk(1), '["%s","%s"]')$$, tests.pick_of(tests.wk(1), '2'), tests.pick_of(tests.wk(1), '3')),
  'Bob ranks Interstellar, then Parasite');
select tests.login('f0000000-0000-0000-0000-00000000000f');
select lives_ok(format($$select public.cast_vote(tests.wk(1), '["%s","%s"]')$$, tests.pick_of(tests.wk(1), '1'), tests.pick_of(tests.wk(1), '2')),
  'Frank changes his vote to The Dark Knight, then Interstellar');

select tests.login('e0000000-0000-0000-0000-00000000000e');
select lives_ok(format($$select public.cast_vote(tests.wk(1), '["%s","%s"]')$$, tests.pick_of(tests.wk(1), '1'), tests.pick_of(tests.wk(1), '3')),
  'Erin ranks The Dark Knight, then Parasite');

-- The winner -----------------------------------------------------------------------------------------
select is((select status from public.weeks where id = tests.wk(1)), 'watching', 'the vote closes early once everyone has voted (Small)');
select is((select tiebreak ->> 'decided_by' from public.weeks where id = tests.wk(1)), 't1',
  'every film has 4 points (Borda), so first places decide');
select is((select winner_title_id from public.weeks where id = tests.wk(1)), '7b000000-0000-0000-0000-000000000001'::uuid,
  'The Dark Knight wins with 2 first places');
select is((select count(*)::int from public.votes), 8, 'after the close everyone sees who voted for what');
select is((select count(*)::int from public.wishlist_items where group_id = 'aa000000-0000-0000-0000-0000000000aa'
  and removed_at is null and lost_votes = 1 and title_id::text like '7b000000%'), 2, 'the losing picks go to the Wishlist as "lost a vote"');
select is((select count(*)::int from public.activity where kind = 'week_winner'), 1, 'the group sees the winner in activity');
select throws_ok($$select public.make_pick(tests.wk(1), '7b000000-0000-0000-0000-000000000004')$$, '22023', 'picks_closed',
  'no picks after the shortlist');

-- Sealed ratings (8.7) ---------------------------------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-00000000000a');
select lives_ok($$select public.rate_title(tests.wk(1), 4.5, 'Loved it', '{"direction":4,"cinematography":5}')$$, 'Alice rates 4.5');
select ok(exists (select 1 from public.watch_log where title_id = '7b000000-0000-0000-0000-000000000001'), 'rating marks it watched');
select throws_ok($$select public.unmark_watched('7b000000-0000-0000-0000-000000000001')$$, '22023', 'already_rated',
  'Mark watched cannot be undone after rating');
select throws_ok($$select public.rate_title(tests.wk(1), 4.25)$$, '22023', 'bad_score', 'half stars only');
select throws_ok($$select public.rate_title(tests.wk(1), 3, null, '{"vibes":3}')$$, '22023', 'bad_craft', 'only the six crafts');
select tests.login('b0000000-0000-0000-0000-00000000000b');
select lives_ok($$select public.rate_title(tests.wk(1), 2, 'Too long', '{"direction":4,"cinematography":1}')$$, 'Bob rates 2');
select is((select count(*)::int from public.ratings), 1, 'Bob sees only his own rating');
select is((select count(*)::int from public.reviews), 1, 'and only his own review');
select throws_ok($$select public.week_verdict(tests.wk(1))$$, '42501', 'sealed', 'the verdict is sealed');
select tests.login('e0000000-0000-0000-0000-00000000000e');
select lives_ok($$select public.rate_title(tests.wk(1), 2.5, null, '{"direction":4,"cinematography":3}')$$, 'Erin rates 2.5');
select is((select status from public.weeks where id = tests.wk(1)), 'watching', 'the reveal waits for Frank');
select is((select count(*)::int from public.week_progress(tests.wk(1)) where rated), 3, 'progress shows who has rated');
select tests.login('f0000000-0000-0000-0000-00000000000f');
select lives_ok($$select public.skip_rating(tests.wk(1))$$, 'Frank taps Skip this week');

-- The reveal ---------------------------------------------------------------------------------------------
select is((select status from public.weeks where id = tests.wk(1)), 'revealed', 'everyone rated or skipped: the reveal');
select throws_ok($$select public.week_verdict(tests.wk(1))$$, '42501', 'sealed', 'Frank has not watched it, so it stays sealed for him');
select is((select count(*)::int from public.ratings), 0, 'and he sees nobody''s rating');
select tests.login('b0000000-0000-0000-0000-00000000000b');
select is((public.week_verdict(tests.wk(1)) ->> 'average')::numeric, 3.0, 'the average, to one decimal');
select is(public.week_verdict(tests.wk(1)) -> 'fans', '["a1000000-0000-0000-0000-00000000000a"]'::jsonb, 'Alice is the biggest fan');
select is(public.week_verdict(tests.wk(1)) -> 'critics', '["b1000000-0000-0000-0000-00000000000b"]'::jsonb, 'Bob is the harshest critic');
select is(public.week_verdict(tests.wk(1)) -> 'craft_split' ->> 'craft', 'cinematography', 'the group split on cinematography');
select is((select count(*)::int from public.callouts), 2, 'Alice and Bob are called out');
select is((select count(*)::int from public.ratings where title_id = '7b000000-0000-0000-0000-000000000001'), 3,
  'members who watched see every rating');

-- Changed my mind (8.12) and late ratings ----------------------------------------------------------------
select lives_ok($$select public.rate_title(tests.wk(1), 3, 'Grew on me')$$, 'Bob changes 2 to 3');
select is((select from_score || '>' || to_score from public.mind_changes), '2.0>3.0', 'shown as changed my mind');
select is((select sealed_score from public.reveal_entries where profile_id = 'b1000000-0000-0000-0000-00000000000b'), 2.0,
  'the sealed rating stays in the reveal record');
select is((public.week_verdict(tests.wk(1)) ->> 'average')::numeric, 3.3, 'the latest rating feeds the average');
select tests.login('f0000000-0000-0000-0000-00000000000f');
select lives_ok($$select public.rate_title(tests.wk(1), 5)$$, 'Frank rates late');
select ok((select late from public.reveal_entries where profile_id = 'f1000000-0000-0000-0000-00000000000f'), 'as a late entry');
select is((select count(*)::int from public.mind_changes), 1, 'a first late rating is not a change of mind');
select ok(exists (select 1 from public.callouts where profile_id = 'f1000000-0000-0000-0000-00000000000f'), 'and is called out (Small)');
select is((public.week_verdict(tests.wk(1)) ->> 'count')::int, 4, 'late ratings join the verdict');

-- Week 2: extension, fill, Me too tiebreak, nobody rates -----------------------------------------------
select tests.login('a0000000-0000-0000-0000-00000000000a');
select public.set_me_too((select id from public.wishlist_items where title_id = '7b000000-0000-0000-0000-000000000003' and removed_at is null), true);
select tests.logout();
select private.tick('2027-03-08 00:01+05:30');
select is((select number from public.weeks where id = tests.wk(2)), 2, 'the next week starts on schedule');
select private.tick('2027-03-09 21:01+05:30');
select ok((select picks_extended and picks_close_at = '2027-03-10 21:00+05:30' and vote_close_at = '2027-03-11 21:00+05:30'
  from public.weeks where id = tests.wk(2)), 'no picks: the deadline extends 24 h once and the vote moves with it');
select private.tick('2027-03-10 21:01+05:30');
select is((select count(*)::int from public.picks where week_id = tests.wk(2) and source = 'fill'), 2,
  'then the Wishlist fills the shortlist');
select is((select status from public.weeks where id = tests.wk(2)), 'voting', 'and the vote opens');
select private.tick('2027-03-11 21:01+05:30');
select is((select tiebreak ->> 'decided_by' from public.weeks where id = tests.wk(2)), 'me_too', 'no votes: Me too decides');
select private.tick('2027-03-15 21:01+05:30');
select ok((select reveal_extended and status = 'watching' from public.weeks where id = tests.wk(2)), 'no ratings: the reveal waits 48 h');
select private.tick('2027-03-17 21:01+05:30');
select is((select status || '/' || skip_reason from public.weeks where id = tests.wk(2)), 'skipped/nobody_rated', 'then the week is skipped');
select is((select week_start_at from public.weeks where id = tests.wk(3)), '2027-03-17 21:01+05:30'::timestamptz,
  'the next week opens only after the last one ends');
select is((select picks_close_at from public.weeks where id = tests.wk(3)), '2027-03-19 18:01+05:30'::timestamptz,
  'and its deadlines move by the same amount');

-- Admin actions ----------------------------------------------------------------------------------------
select tests.login('b0000000-0000-0000-0000-00000000000b');
select throws_ok($$select public.admin_skip_week(tests.wk(3))$$, '42501', 'not_allowed', 'members cannot skip a week');
select throws_ok($$select public.make_pick(tests.wk(3), '7b000000-0000-0000-0000-000000000001')$$, '22023', 'already_watched',
  'a film the group watched cannot be picked again');
select tests.login('a0000000-0000-0000-0000-00000000000a');
select lives_ok($$select public.admin_skip_week(tests.wk(3))$$, 'admins can');

-- A Large group: open nominations, upvotes and a 3-star budget -------------------------------------------
select tests.logout();
insert into public.groups (id, name, invite_token, created_by, size_preset, pick_mode, vote_mode, reveal_rule, created_at) values
  ('cc000000-0000-0000-0000-0000000000cc', 'Group C', 'token-c', 'a1000000-0000-0000-0000-00000000000a',
   'large', 'nominate', 'stars', 'share_or_deadline', '2027-01-01');
insert into public.memberships (group_id, profile_id, role) values
  ('cc000000-0000-0000-0000-0000000000cc', 'a1000000-0000-0000-0000-00000000000a', 'owner'),
  ('cc000000-0000-0000-0000-0000000000cc', 'b1000000-0000-0000-0000-00000000000b', 'member'),
  ('cc000000-0000-0000-0000-0000000000cc', 'e1000000-0000-0000-0000-00000000000e', 'member');
select private.ensure_week('cc000000-0000-0000-0000-0000000000cc', '2027-03-01 10:00+05:30');
create function tests.wc() returns uuid language sql as $$
  select id from public.weeks where group_id = 'cc000000-0000-0000-0000-0000000000cc';
$$;
select tests.login('a0000000-0000-0000-0000-00000000000a');
select public.make_pick(tests.wc(), '7b000000-0000-0000-0000-000000000001');
select tests.login('b0000000-0000-0000-0000-00000000000b');
select is((select count(*)::int from public.picks where group_id = 'cc000000-0000-0000-0000-0000000000cc'), 1,
  'Large groups see nominations so they can upvote');
select throws_ok($$select public.make_pick(tests.wc(), '7b000000-0000-0000-0000-000000000001')$$, '22023', 'already_nominated',
  'a nominated film is upvoted, not nominated twice');
select is(public.set_upvote(tests.pick_of(tests.wc(), '1'), true), 1, 'Bob upvotes it');
select public.make_pick(tests.wc(), '7b000000-0000-0000-0000-000000000002');
select tests.logout();
select private.tick('2027-03-02 21:01+05:30');
select tests.login('e0000000-0000-0000-0000-00000000000e');
select throws_ok(format($$select public.cast_vote(tests.wc(), '{"%s":2}')$$, tests.pick_of(tests.wc(), '1')),
  '22023', 'three_stars', 'the budget is exactly 3 stars');
select lives_ok(format($$select public.cast_vote(tests.wc(), '{"%s":2,"%s":1}')$$, tests.pick_of(tests.wc(), '1'), tests.pick_of(tests.wc(), '2')),
  'Erin spreads 3 stars');
select tests.login('a0000000-0000-0000-0000-00000000000a');
select throws_ok(format($$select public.cast_vote(tests.wc(), '{"%s":3}')$$, tests.pick_of(tests.wc(), '1')),
  '22023', 'bad_ballot', 'no stars on your own pick');

-- A Medium group: four pickers by rotation; someone joining mid-week waits ----------------------------
select tests.logout();
insert into public.groups (id, name, invite_token, created_by, size_preset, pick_mode, vote_mode, reveal_rule, created_at) values
  ('dd000000-0000-0000-0000-0000000000dd', 'Group D', 'token-d', 'a1000000-0000-0000-0000-00000000000a',
   'medium', 'rotation', 'stars', 'share_or_deadline', '2027-01-01');
insert into public.memberships (group_id, profile_id, role, joined_at) values
  ('dd000000-0000-0000-0000-0000000000dd', 'a1000000-0000-0000-0000-00000000000a', 'owner', '2027-01-01'),
  ('dd000000-0000-0000-0000-0000000000dd', 'b1000000-0000-0000-0000-00000000000b', 'member', '2027-01-02'),
  ('dd000000-0000-0000-0000-0000000000dd', 'e1000000-0000-0000-0000-00000000000e', 'member', '2027-01-03'),
  ('dd000000-0000-0000-0000-0000000000dd', 'f1000000-0000-0000-0000-00000000000f', 'member', '2027-01-04'),
  ('dd000000-0000-0000-0000-0000000000dd', 'c1000000-0000-0000-0000-00000000000c', 'member', '2027-01-05');
select private.ensure_week('dd000000-0000-0000-0000-0000000000dd', '2027-03-01 10:00+05:30');
select is((select array_agg(profile_id order by profile_id) from public.week_members wm
  join public.weeks w on w.id = wm.week_id where w.group_id = 'dd000000-0000-0000-0000-0000000000dd' and wm.expected_picker),
  array['a1000000-0000-0000-0000-00000000000a', 'b1000000-0000-0000-0000-00000000000b',
        'e1000000-0000-0000-0000-00000000000e', 'f1000000-0000-0000-0000-00000000000f']::uuid[],
  'four pickers, longest-serving first');
update public.weeks set status = 'skipped', ended_at = '2027-03-07 22:00+05:30' where group_id = 'dd000000-0000-0000-0000-0000000000dd';
select private.ensure_week('dd000000-0000-0000-0000-0000000000dd', '2027-03-08 10:00+05:30');
select ok((select wm.expected_picker from public.week_members wm join public.weeks w on w.id = wm.week_id
  where w.group_id = 'dd000000-0000-0000-0000-0000000000dd' and w.number = 2 and wm.profile_id = 'c1000000-0000-0000-0000-00000000000c'),
  'next week, the one who has not had a turn picks');
select tests.login('c0000000-0000-0000-0000-00000000000c');
select lives_ok($$select public.make_pick((select id from public.weeks where group_id = 'dd000000-0000-0000-0000-0000000000dd' and number = 2),
  '7b000000-0000-0000-0000-000000000001')$$, 'watched is per group: Group A saw it, Group D can still pick it');

select * from finish();
rollback;
