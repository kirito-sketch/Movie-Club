-- The simple flow (D76 to D84): take turns to choose, watch whenever, rate any time.
-- Recommending with your own stars, stars shown at once, thoughts behind the watched gate,
-- changed my mind, the clock, and isolation between groups.
begin;
\ir _fixtures.psql
select plan(44);

insert into public.titles (id, tmdb_id, title, year, runtime) values
  ('7f000000-0000-0000-0000-000000000001', 930001, 'Heat', 1995, 170),
  ('7f000000-0000-0000-0000-000000000002', 930002, 'Collateral', 2004, 120),
  ('7f000000-0000-0000-0000-000000000003', 930003, 'Thief', 1981, 123);

create function tests.as_(p text) returns void language sql as $$
  select tests.login(case p when 'alice' then 'a0000000-0000-0000-0000-00000000000a'::uuid
    when 'bob' then 'b0000000-0000-0000-0000-00000000000b'::uuid
    else 'c0000000-0000-0000-0000-00000000000c'::uuid end);
$$;
create function tests.week(n int) returns uuid language sql security definer as $$
  select id from public.weeks where group_id = 'aa000000-0000-0000-0000-0000000000aa' and number = n;
$$;
grant execute on all functions in schema tests to authenticated;

-- The clock -----------------------------------------------------------------------------------------
select tests.as_('alice');
select throws_ok($$ select private.tick() $$, '42501', null, 'members cannot run the clock');
select throws_ok($$ select private.ensure_week('aa000000-0000-0000-0000-0000000000aa') $$, '42501', null,
  'or start a week themselves');
select lives_ok($$ select public.catch_up('aa000000-0000-0000-0000-0000000000aa') $$, 'catch up starts week 1 straight away');
select lives_ok($$ select public.catch_up('aa000000-0000-0000-0000-0000000000aa') $$, 'and is safe to call again');
select is((select count(*)::int from public.weeks where group_id = 'aa000000-0000-0000-0000-0000000000aa'), 1, 'one week, not two');
select is((select array[status, chooser_id::text] from public.weeks where id = tests.week(1)),
  array['choosing', 'a1000000-0000-0000-0000-00000000000a'], 'it is Alice''s turn to choose (longest-serving)');
select tests.as_('carol');
select throws_ok($$ select public.catch_up('aa000000-0000-0000-0000-0000000000aa') $$, 'P0002', null, 'not in the group: not found');
select is((select count(*)::int from public.weeks), 0, 'and another group''s weeks are invisible');

-- Recommending -------------------------------------------------------------------------------------
select tests.as_('bob');
select is(public.recommend('aa000000-0000-0000-0000-0000000000aa', '7f000000-0000-0000-0000-000000000001',
  'Go for the diner scene.', 5, 'The ending at the airport wrecked me.') ->> 'status', 'ok', 'Bob recommends Heat, having seen it');
select ok((select exists (select 1 from public.watch_log where profile_id = 'b1000000-0000-0000-0000-00000000000b'
  and title_id = '7f000000-0000-0000-0000-000000000001')), 'that marks it watched for him');
select is((select body from public.thoughts where profile_id = 'b1000000-0000-0000-0000-00000000000b'),
  'The ending at the airport wrecked me.', 'and keeps his thoughts');
select throws_ok($$ select public.recommend('aa000000-0000-0000-0000-0000000000aa', '7f000000-0000-0000-0000-000000000002', null, 6) $$,
  'bad_score', 'stars are half-steps from 0.5 to 5');
select lives_ok($$ select public.recommend('aa000000-0000-0000-0000-0000000000aa', '7f000000-0000-0000-0000-000000000002', 'Cruise as a villain.') $$,
  'Bob recommends Collateral, wanting to see it');

select tests.as_('alice');
select is((select score from public.ratings where profile_id = 'b1000000-0000-0000-0000-00000000000b'), 5.0,
  'Alice sees Bob''s stars straight away');
select is((select count(*)::int from public.thoughts), 0, 'but not his thoughts: she has not watched it');
select tests.as_('carol');
select is((select count(*)::int from public.ratings), 0, 'another group sees no stars');

-- Choosing --------------------------------------------------------------------------------------
select tests.as_('bob');
select throws_ok($$ select public.choose_film(tests.week(1), '7f000000-0000-0000-0000-000000000001') $$,
  '42501', 'not_your_turn', 'Bob cannot choose on Alice''s turn');
select throws_ok($$ select public.pass_turn(tests.week(1)) $$, '42501', 'not_your_turn', 'or pass her turn');
select tests.as_('alice');
select is(public.pass_turn(tests.week(1)), 'b1000000-0000-0000-0000-00000000000b'::uuid, 'Alice passes: Bob''s turn');
select tests.as_('bob');
select lives_ok($$ select public.choose_film(tests.week(1), '7f000000-0000-0000-0000-000000000001') $$, 'Bob chooses Heat');
select is((select array[status, winner_method, chosen_by::text] from public.weeks where id = tests.week(1)),
  array['watching', 'turn', 'b1000000-0000-0000-0000-00000000000b'], 'everyone sees it at once');
select ok((select removed_at is not null from public.wishlist_items where title_id = '7f000000-0000-0000-0000-000000000001'),
  'it leaves Recommendations');
select throws_ok($$ select public.choose_film(tests.week(1), '7f000000-0000-0000-0000-000000000002') $$,
  'already_chosen', 'once chosen, that is the film');

-- Watching and rating ---------------------------------------------------------------------------------
select tests.as_('alice');
select is((select array_agg(watched order by profile_id) from public.film_progress('aa000000-0000-0000-0000-0000000000aa',
  '7f000000-0000-0000-0000-000000000001')), array[false, true], 'who has watched it: Bob, not Alice');
select ok(not private.can_discuss(tests.week(1)), 'Alice cannot see the Discussion yet');
select lives_ok($$ select public.mark_watched('7f000000-0000-0000-0000-000000000001', 'aa000000-0000-0000-0000-0000000000aa') $$,
  'Alice marks it watched');
select ok(private.can_discuss(tests.week(1)), 'the Discussion opens without a rating');
select is((select count(*)::int from public.thoughts), 1, 'and Bob''s thoughts open too');
select lives_ok($$ select public.rate_film('aa000000-0000-0000-0000-0000000000aa', '7f000000-0000-0000-0000-000000000001', 3, 'Long.') $$,
  'Alice rates it');
select lives_ok($$ select public.rate_film('aa000000-0000-0000-0000-0000000000aa', '7f000000-0000-0000-0000-000000000001', 4) $$,
  'then changes her mind');
select is((select array[from_score, to_score] from public.mind_changes where profile_id = 'a1000000-0000-0000-0000-00000000000a'),
  array[3.0, 4.0], 'which is a change of mind in week 1');
select is((select body from public.thoughts where profile_id = 'a1000000-0000-0000-0000-00000000000a'), 'Long.',
  'changing only the stars keeps her thoughts');
select lives_ok($$ select public.rate_film('aa000000-0000-0000-0000-0000000000aa', '7f000000-0000-0000-0000-000000000001', 4, '') $$,
  'an empty note clears them');
select is((select count(*)::int from public.thoughts where profile_id = 'a1000000-0000-0000-0000-00000000000a'), 0, 'gone');
select tests.as_('carol');
select throws_ok($$ select public.rate_film('aa000000-0000-0000-0000-0000000000aa', '7f000000-0000-0000-0000-000000000001', 4) $$,
  'P0002', null, 'nobody rates in another group');

-- The next weeks -----------------------------------------------------------------------------------
select tests.logout();
select private.tick(now() + interval '7 days');
select is((select array[status, chooser_id::text] from public.weeks where id = tests.week(2)),
  array['choosing', 'a1000000-0000-0000-0000-00000000000a'], 'a week later week 2 starts: back to Alice');
select is((select status from public.weeks where id = tests.week(1)), 'watching', 'Heat stays open to watch and rate');
select private.tick(now() + interval '7 days');
select is((select count(*)::int from public.weeks where group_id = 'aa000000-0000-0000-0000-0000000000aa'), 2,
  'the clock is safe to run again');
select private.tick(now() + interval '14 days');
select is((select array[status, skip_reason] from public.weeks where id = tests.week(2)), array['skipped', 'no_choice'],
  'a week nobody chose for is skipped when the next one starts');
select is((select chooser_id from public.weeks where id = tests.week(3)), 'b1000000-0000-0000-0000-00000000000b'::uuid,
  'and the turn moves on to Bob');

select tests.as_('alice');
select throws_ok($$ select public.choose_film(tests.week(3), '7f000000-0000-0000-0000-000000000001') $$,
  'already_watched', 'the group does not choose a film twice');
select lives_ok($$ select public.choose_film(tests.week(3), '7f000000-0000-0000-0000-000000000003') $$,
  'an admin can choose instead of Bob');
select is((select winner_method from public.weeks where id = tests.week(3)), 'admin', 'shown as chosen by an admin');
select is((select array_agg(status order by number desc) from public.history_weeks('aa000000-0000-0000-0000-0000000000aa')),
  array['watching', 'skipped', 'watching'], 'History has every week');

select * from finish();
rollback;
