-- Demo data for local development (npx supabase db reset). Never run against production.
--
-- Group "Sunday Night Cinema" with 4 members. To act as one of them, open the app,
-- tap "I'm already a member" and enter that person's device code:
--   Kiran (owner)  SEEDKRAN
--   Ravi  (admin)  SEEDRAV2
--   Maya  (member) SEEDMAYA
--   Sam   (member) SEEDSAM2
-- Each code works once; run `npx supabase db reset` to get them back.
-- A fifth friend can join with the group link /j/demo-sunday-night and code NEWBE2.
--
-- A second group, "Office Film Club" (Ravi only), shows that groups never see each other.
-- Wishlist films are below, then two revealed weeks (History) and this week, where the group
-- is watching The Dark Knight: Kiran has rated it (sealed), Maya has watched it.
-- Weeks 1 and 2 have takes, replies, reactions and Making Of links; Kiran has opened
-- the discussion of The Dark Knight with one take (Kiran and Maya can see it once Maya rates).

insert into public.profiles (id, display_name, avatar_preset, country) values
  ('11111111-0000-4000-8000-000000000001', 'Kiran', 'p01', 'IN'),
  ('11111111-0000-4000-8000-000000000002', 'Ravi', 'p02', 'IN'),
  ('11111111-0000-4000-8000-000000000003', 'Maya', 'p03', 'IN'),
  ('11111111-0000-4000-8000-000000000004', 'Sam', 'p04', 'GB');

insert into public.groups (id, name, tagline, timezone, invite_token, created_by, created_at) values
  ('22222222-0000-4000-8000-000000000001', 'Sunday Night Cinema', 'Slow films, loud opinions', 'Asia/Kolkata',
   'demo-sunday-night', '11111111-0000-4000-8000-000000000001', now() - interval '60 days'),
  ('22222222-0000-4000-8000-000000000002', 'Office Film Club', 'Fridays after work', 'Asia/Kolkata',
   'demo-office-club', '11111111-0000-4000-8000-000000000002', now() - interval '20 days');

insert into public.memberships (group_id, profile_id, role, joined_at, invited_by) values
  ('22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000001', 'owner', now() - interval '60 days', null),
  ('22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000002', 'admin', now() - interval '59 days', '11111111-0000-4000-8000-000000000001'),
  ('22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000003', 'member', now() - interval '58 days', '11111111-0000-4000-8000-000000000001'),
  ('22222222-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000004', 'member', now() - interval '40 days', '11111111-0000-4000-8000-000000000002'),
  ('22222222-0000-4000-8000-000000000002', '11111111-0000-4000-8000-000000000002', 'owner', now() - interval '20 days', null);

-- Personal codes in every state, so the Members page shows them all.
insert into public.invites (group_id, code, made_for, created_by, created_at, expires_at, status, used_by, used_at) values
  ('22222222-0000-4000-8000-000000000001', 'NEWBE2', 'Priya', '11111111-0000-4000-8000-000000000001', now() - interval '1 hour', now() + interval '47 hours', 'waiting', null, null),
  ('22222222-0000-4000-8000-000000000001', 'SAMXYZ', 'Sam', '11111111-0000-4000-8000-000000000002', now() - interval '41 days', now() - interval '39 days', 'used', '11111111-0000-4000-8000-000000000004', now() - interval '40 days'),
  ('22222222-0000-4000-8000-000000000001', 'LATE22', 'Dev', '11111111-0000-4000-8000-000000000001', now() - interval '5 days', now() - interval '3 days', 'waiting', null, null),
  ('22222222-0000-4000-8000-000000000001', 'NVRMND', 'Anu', '11111111-0000-4000-8000-000000000001', now() - interval '2 days', now() + interval '1 day', 'revoked', null, null);

insert into public.device_codes (profile_id, code_hash, expires_at) values
  ('11111111-0000-4000-8000-000000000001', private.hash_code('SEEDKRAN'), now() + interval '365 days'),
  ('11111111-0000-4000-8000-000000000002', private.hash_code('SEEDRAV2'), now() + interval '365 days'),
  ('11111111-0000-4000-8000-000000000003', private.hash_code('SEEDMAYA'), now() + interval '365 days'),
  ('11111111-0000-4000-8000-000000000004', private.hash_code('SEEDSAM2'), now() + interval '365 days');

-- Phase 2: films. Catalogue rows match the sample TMDB data used when no TMDB key is set.
insert into public.titles (id, tmdb_id, title, original_title, year, runtime, director, genres, poster_path, backdrop_path, tmdb_rating, certification_by_country, streaming_by_country, tmdb_synced_at, overview) values
  ('33333333-0000-4000-8000-000000000155', 155, 'The Dark Knight', null, 2008, 152, 'Christopher Nolan', '{Drama,Action,Crime,Thriller}', '/qJ2tW6WMUDux911r6m7haRef0WH.jpg', '/dqK9Hag1054tghRQSqLSfrkvQnA.jpg', 8.5, '{"US":"PG-13","IN":"UA"}', '{"IN":[{"id":8,"name":"Netflix"}],"US":[{"id":1899,"name":"Max"}]}', now(), 'Batman raises the stakes in his war on crime, until a rising criminal mastermind known as the Joker unleashes a reign of chaos on Gotham.'),
  ('33333333-0000-4000-8000-000000496243', 496243, 'Parasite', '기생충', 2019, 133, 'Bong Joon Ho', '{Comedy,Thriller,Drama}', '/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg', '/TU9NIjwzjoKPwQHoHshkFcQUCG.jpg', 8.5, '{"US":"R","IN":"A"}', '{"IN":[{"id":119,"name":"Amazon Prime Video"}],"US":[{"id":1899,"name":"Max"}]}', now(), 'All unemployed, Ki-taek''s family takes peculiar interest in the wealthy and glamorous Parks for their livelihood until they get entangled in an unexpected incident.'),
  ('33333333-0000-4000-8000-000000000129', 129, 'Spirited Away', '千と千尋の神隠し', 2001, 125, 'Hayao Miyazaki', '{Animation,Family,Fantasy}', '/39wmItIWsg5sZMyRUHLkWBcuVCM.jpg', '/Ab8mkHmkYADjU7wQiOkia9BzGvS.jpg', 8.5, '{"US":"PG","IN":"U"}', '{"IN":[{"id":8,"name":"Netflix"}],"US":[{"id":1899,"name":"Max"}]}', now(), 'A young girl, Chihiro, becomes trapped in a strange new world of spirits and must find the courage to free her family.'),
  ('33333333-0000-4000-8000-000000000238', 238, 'The Godfather', null, 1972, 175, 'Francis Ford Coppola', '{Drama,Crime}', '/3bhkrj58Vtu7enYsRolD1fZdja1.jpg', '/tmU7GeKVybMWFButWEGl2M4GeiP.jpg', 8.7, '{"US":"R","IN":"A"}', '{"US":[{"id":531,"name":"Paramount Plus"}]}', now(), 'A chronicle of the Corleone crime family. When patriarch Vito barely survives an attempt on his life, his youngest son Michael steps in.'),
  ('33333333-0000-4000-8000-000000000550', 550, 'Fight Club', null, 1999, 139, 'David Fincher', '{Drama}', '/pB8BM7pdSp6B6Ih7QZ4DrQ3PmJK.jpg', '/hZkgoQYus5vegHoetLkCJzb17zJ.jpg', 8.4, '{"US":"R","IN":"A"}', '{"IN":[{"id":8,"name":"Netflix"}],"US":[{"id":9,"name":"Amazon Prime Video"}]}', now(), 'An insomniac and a slippery soap salesman channel primal aggression into a shocking new form of therapy.'),
  ('33333333-0000-4000-8000-000000000680', 680, 'Pulp Fiction', null, 1994, 154, 'Quentin Tarantino', '{Thriller,Crime}', '/d5iIlFn5s0ImszYzBPb8JPIfbXD.jpg', '/suaEOtk1N1sgg2MTM7oZd2cfVp3.jpg', 8.5, '{"US":"R","IN":"A"}', '{"IN":[{"id":119,"name":"Amazon Prime Video"}]}', now(), 'A hit man, his philosophical partner, a gangster''s moll and a washed-up boxer converge in three stories that trip back and forth in time.');

insert into public.group_titles (group_id, title_id, recommended_by, spine_color, created_at) values
  ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000155', '11111111-0000-4000-8000-000000000002', '#2c4a63', now() - interval '20 days'),
  ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000496243', '11111111-0000-4000-8000-000000000003', '#43705b', now() - interval '12 days'),
  ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000129', '11111111-0000-4000-8000-000000000004', '#623e33', now() - interval '6 days'),
  ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000238', '11111111-0000-4000-8000-000000000001', '#5a4022', now() - interval '3 days'),
  ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000550', '11111111-0000-4000-8000-000000000002', '#6b3b4a', now() - interval '2 days'),
  ('22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000680', '11111111-0000-4000-8000-000000000003', '#7a2e25', now() - interval '1 day'),
  -- The same film in another group is that group's own copy.
  ('22222222-0000-4000-8000-000000000002', '33333333-0000-4000-8000-000000000155', '11111111-0000-4000-8000-000000000002', '#2c4a63', now() - interval '5 days');

insert into public.wishlist_items (id, group_id, title_id, added_by, pitch, created_at) values
  ('44444444-0000-4000-8000-000000000001', '22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000155', '11111111-0000-4000-8000-000000000002', 'The interrogation scene alone.', now() - interval '20 days'),
  ('44444444-0000-4000-8000-000000000002', '22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000496243', '11111111-0000-4000-8000-000000000003', 'Go in knowing nothing. Trust me.', now() - interval '12 days'),
  ('44444444-0000-4000-8000-000000000003', '22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000129', '11111111-0000-4000-8000-000000000004', null, now() - interval '6 days'),
  ('44444444-0000-4000-8000-000000000004', '22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000238', '11111111-0000-4000-8000-000000000001', 'Three hours. Clear your Sunday.', now() - interval '3 days'),
  ('44444444-0000-4000-8000-000000000005', '22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000550', '11111111-0000-4000-8000-000000000002', null, now() - interval '2 days'),
  ('44444444-0000-4000-8000-000000000006', '22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000680', '11111111-0000-4000-8000-000000000003', 'For the dance scene and nothing else.', now() - interval '1 day'),
  ('44444444-0000-4000-8000-000000000007', '22222222-0000-4000-8000-000000000002', '33333333-0000-4000-8000-000000000155', '11111111-0000-4000-8000-000000000002', 'Office classic.', now() - interval '5 days');

insert into public.me_toos (wishlist_item_id, profile_id, group_id) values
  ('44444444-0000-4000-8000-000000000002', '11111111-0000-4000-8000-000000000001', '22222222-0000-4000-8000-000000000001'),
  ('44444444-0000-4000-8000-000000000002', '11111111-0000-4000-8000-000000000004', '22222222-0000-4000-8000-000000000001'),
  ('44444444-0000-4000-8000-000000000002', '11111111-0000-4000-8000-000000000002', '22222222-0000-4000-8000-000000000001'),
  ('44444444-0000-4000-8000-000000000004', '11111111-0000-4000-8000-000000000003', '22222222-0000-4000-8000-000000000001'),
  ('44444444-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000004', '22222222-0000-4000-8000-000000000001');

insert into public.activity (group_id, actor_id, kind, payload, created_at)
select w.group_id, w.added_by, 'wishlist_add',
       jsonb_build_object('item_id', w.id, 'title_id', w.title_id, 'pitch', w.pitch), w.created_at
from public.wishlist_items w;

-- ---------------------------------------------------------------------------------------------
-- Weeks (Phase 3). Written directly, as the engine would have left them.
-- Films: 550 Fight Club, 680 Pulp Fiction, 129 Spirited Away, 238 The Godfather,
--        155 The Dark Knight, 496243 Parasite.
-- ---------------------------------------------------------------------------------------------

create temporary table seed_w (n int, id uuid, start_d int, winner_suffix text);
insert into seed_w values
  (1, '55555555-0000-4000-8000-000000000001', 22, '000000000550'),
  (2, '55555555-0000-4000-8000-000000000002', 15, '000000496243'),
  (3, '55555555-0000-4000-8000-000000000003', 3, '000000000155');
alter table seed_w add column winner_title_id uuid;
update seed_w set winner_title_id = ('33333333-0000-4000-8000-' || winner_suffix)::uuid;

-- Week n starts start_d days ago: picks close a day later, the vote a day after, the reveal four days after that.
insert into public.weeks (id, group_id, number, status, size_preset, pick_mode, vote_mode, reveal_rule,
  scheduled_start, week_start_at, picks_close_at, vote_close_at, reveal_at,
  shortlist_revealed_at, vote_closed_at, revealed_at, ended_at, winner_title_id, winner_method)
select id, '22222222-0000-4000-8000-000000000001', n, case when n = 3 then 'watching' else 'revealed' end,
  'small', 'everyone', 'ranked', 'all_or_deadline',
  now() - make_interval(days => start_d), now() - make_interval(days => start_d),
  now() - make_interval(days => start_d - 1), now() - make_interval(days => start_d - 2), now() - make_interval(days => start_d - 6),
  now() - make_interval(days => start_d - 1), now() - make_interval(days => start_d - 2),
  case when n < 3 then now() - make_interval(days => start_d - 5) end,
  case when n < 3 then now() - make_interval(days => start_d - 5) end,
  ('33333333-0000-4000-8000-' || winner_suffix)::uuid, 'vote'
from seed_w;

insert into public.week_members (week_id, profile_id, group_id, expected_picker, can_vote, counts_for_reveal)
select w.id, m.profile_id, m.group_id, true, true, true
from seed_w w cross join public.memberships m where m.group_id = '22222222-0000-4000-8000-000000000001';

-- Picks: (week, picker, film, pitch)
create temporary table seed_p (n int, who int, film text, pitch text);
insert into seed_p values
  (1, 1, '000000000238', 'Three hours. Clear your Sunday.'), (1, 2, '000000000550', 'We do not talk about it. We watch it.'),
  (1, 3, '000000000680', 'For the dance scene and nothing else.'), (1, 4, '000000000129', 'Bring tissues.'),
  (2, 1, '000000000238', 'Still three hours. Still worth it.'), (2, 2, '000000000155', 'The interrogation scene alone.'),
  (2, 3, '000000496243', 'Go in knowing nothing. Trust me.'), (2, 4, '000000000129', 'Bring tissues. I mean it.'),
  (3, 1, '000000000238', 'Third time lucky?'), (3, 2, '000000000155', 'The interrogation scene alone.'),
  (3, 3, '000000000680', 'Royale with cheese.'), (3, 4, '000000000129', 'The bathhouse. On a big screen.');
insert into public.picks (id, group_id, week_id, profile_id, title_id, pitch, source, created_at)
select ('66666666-0000-4000-8000-0000000000' || p.n || p.who)::uuid, '22222222-0000-4000-8000-000000000001', w.id,
  ('11111111-0000-4000-8000-00000000000' || p.who)::uuid, ('33333333-0000-4000-8000-' || p.film)::uuid, p.pitch, 'wishlist',
  now() - make_interval(days => w.start_d) + make_interval(hours => p.who)
from seed_p p join seed_w w on w.n = p.n;
update public.weeks w set winner_pick_id = p.id
from public.picks p where p.week_id = w.id and p.title_id = w.winner_title_id;

-- Ranked ballots, best first: (week, voter, films)
create temporary table seed_v (n int, who int, films text[]);
insert into seed_v values
  (1, 1, '{000000000550,000000000680,000000000129}'), (1, 2, '{000000000680,000000000238,000000000129}'),
  (1, 3, '{000000000550,000000000129,000000000238}'), (1, 4, '{000000000550,000000000238,000000000680}'),
  (2, 1, '{000000496243,000000000155,000000000129}'), (2, 2, '{000000496243,000000000238,000000000129}'),
  (2, 3, '{000000000155,000000000129,000000000238}'), (2, 4, '{000000000155,000000496243,000000000238}'),
  (3, 1, '{000000000155,000000000680,000000000129}'), (3, 2, '{000000000680,000000000238,000000000129}'),
  (3, 3, '{000000000155,000000000238,000000000129}'), (3, 4, '{000000000155,000000000680,000000000238}');
insert into public.votes (week_id, profile_id, pick_id, group_id, rank)
select w.id, ('11111111-0000-4000-8000-00000000000' || v.who)::uuid, p.id, '22222222-0000-4000-8000-000000000001', f.ord
from seed_v v join seed_w w on w.n = v.n
cross join lateral unnest(v.films) with ordinality as f(film, ord)
join public.picks p on p.week_id = w.id and p.title_id = ('33333333-0000-4000-8000-' || f.film)::uuid;

-- The points table and how each winner was decided, as the engine records it.
update public.weeks w set tiebreak = jsonb_build_object(
  'winner', w.winner_pick_id,
  'decided_by', case w.number when 2 then 'me_too' else 'points' end,
  'tied', case w.number when 2 then (select jsonb_agg(id) from public.picks where week_id = w.id and title_id in
    ('33333333-0000-4000-8000-000000496243', '33333333-0000-4000-8000-000000000155')) else jsonb_build_array(w.winner_pick_id) end,
  'candidates', (
    select jsonb_agg(jsonb_build_object('pick_id', t.id, 'points', t.points, 't1', t.t1, 'me_too', 0, 'waited', 0,
      'draw', md5(w.id::text || t.id::text)))
    from (
      select p.id, coalesce(sum(4 - v.rank), 0) as points, count(*) filter (where v.rank = 1) as t1
      from public.picks p left join public.votes v on v.pick_id = p.id where p.week_id = w.id group by p.id
    ) t))
where w.group_id = '22222222-0000-4000-8000-000000000001';

-- The Wishlist after three weeks: winners leave it, losing picks carry "lost a vote".
update public.wishlist_items set removed_at = now() - interval '17 days'
where id = '44444444-0000-4000-8000-000000000005';
update public.wishlist_items set removed_at = now() - interval '13 days' where id = '44444444-0000-4000-8000-000000000002';
update public.wishlist_items set removed_at = now() - interval '1 day' where id = '44444444-0000-4000-8000-000000000001';
update public.wishlist_items set lost_votes = 3, last_lost_at = now() - interval '1 day'
where id in ('44444444-0000-4000-8000-000000000004', '44444444-0000-4000-8000-000000000003');
update public.wishlist_items set lost_votes = 2, last_lost_at = now() - interval '1 day' where id = '44444444-0000-4000-8000-000000000006';

-- Ratings and reviews: (week, member, stars, review, direction, writing, cinematography, music, editing, performances)
create temporary table seed_r (n int, who int, score numeric, body text, cd int, cw int, cc int, cm int, ce int, cp int);
insert into seed_r values
  (1, 1, 4, 'Holds up. The ending still lands, even when you know it.', 4, 4, 4, 4, 5, 4),
  (1, 2, 4.5, 'I have now seen it nine times. Ask me about the IKEA scene.', 5, 4, 4, 5, 5, 5),
  (1, 3, 2.5, 'Admired it more than I liked it. It is very pleased with itself.', 3, 2, 4, 2, 4, 4),
  (1, 4, 4, null, 4, 4, 4, 3, 4, 5),
  (2, 1, 5, 'The house is the best character in any film this year.', 5, 5, 5, 4, 5, 5),
  (2, 2, 4.5, 'The peach scene. That is all.', 5, 5, 5, 2, 5, 4),
  (2, 3, 5, 'Told you. Go in knowing nothing.', 5, 5, 5, 5, 5, 5),
  (2, 4, 4.5, 'Tonal whiplash in the best way.', 4, 5, 4, 3, 4, 5),
  (3, 1, 4.5, 'Sealed until Sunday, but: wow, the truck flip.', 5, 4, 5, 5, 4, 5);
insert into public.watch_log (profile_id, title_id, watched_at, via_group_id)
select ('11111111-0000-4000-8000-00000000000' || r.who)::uuid, w.winner_title_id, now() - make_interval(days => w.start_d - 3),
  '22222222-0000-4000-8000-000000000001'
from seed_r r join seed_w w on w.n = r.n;
insert into public.watch_log (profile_id, title_id, watched_at, via_group_id) values
  ('11111111-0000-4000-8000-000000000003', '33333333-0000-4000-8000-000000000155', now() - interval '6 hours', '22222222-0000-4000-8000-000000000001');
insert into public.ratings (profile_id, title_id, score, updated_at)
select ('11111111-0000-4000-8000-00000000000' || r.who)::uuid, w.winner_title_id, r.score, now() - make_interval(days => w.start_d - 4)
from seed_r r join seed_w w on w.n = r.n;
insert into public.rating_versions (profile_id, title_id, score, created_at)
select profile_id, title_id, score, updated_at from public.ratings;
insert into public.reviews (week_id, profile_id, group_id, title_id, body, craft_direction, craft_writing,
  craft_cinematography, craft_music, craft_editing, craft_performances, created_at)
select w.id, ('11111111-0000-4000-8000-00000000000' || r.who)::uuid, '22222222-0000-4000-8000-000000000001', w.winner_title_id,
  r.body, r.cd, r.cw, r.cc, r.cm, r.ce, r.cp, now() - make_interval(days => w.start_d - 4)
from seed_r r join seed_w w on w.n = r.n;

-- The reveal record for weeks 1 and 2, call-outs, and one change of mind (Sam, week 1: 4 to 3.5).
insert into public.reveal_entries (week_id, profile_id, group_id, title_id, sealed_score, created_at)
select r.week_id, r.profile_id, r.group_id, r.title_id, ra.score, w.revealed_at
from public.reviews r join public.weeks w on w.id = r.week_id and w.status = 'revealed'
join public.ratings ra on ra.profile_id = r.profile_id and ra.title_id = r.title_id;
insert into public.callouts (group_id, week_id, profile_id, score, others_average, created_at)
select w.group_id, w.id, o.profile_id, o.score, o.others_average, w.revealed_at
from public.weeks w
cross join lateral private.outliers((select jsonb_agg(jsonb_build_object('profile_id', profile_id, 'score', sealed_score))
  from public.reveal_entries where week_id = w.id), w.size_preset) o
where w.status = 'revealed';
update public.ratings set score = 3.5, updated_at = now() - interval '12 days'
where profile_id = '11111111-0000-4000-8000-000000000004' and title_id = '33333333-0000-4000-8000-000000000550';
insert into public.rating_versions (profile_id, title_id, score, created_at) values
  ('11111111-0000-4000-8000-000000000004', '33333333-0000-4000-8000-000000000550', 3.5, now() - interval '12 days');
insert into public.mind_changes (group_id, week_id, profile_id, from_score, to_score, created_at) values
  ('22222222-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000004', 4, 3.5, now() - interval '12 days');

insert into public.activity (group_id, actor_id, kind, payload, created_at)
select w.group_id, p.profile_id, 'week_winner',
  jsonb_build_object('week_id', w.id, 'number', w.number, 'title_id', w.winner_title_id, 'method', 'vote'), w.vote_closed_at
from public.weeks w join public.picks p on p.id = w.winner_pick_id
where w.group_id = '22222222-0000-4000-8000-000000000001';
insert into public.activity (group_id, kind, payload, created_at)
select group_id, 'week_revealed', jsonb_build_object('week_id', id, 'number', number, 'title_id', winner_title_id), revealed_at
from public.weeks where status = 'revealed' and group_id = '22222222-0000-4000-8000-000000000001';

-- ---------------------------------------------------------------------------------------------
-- Discussion (Phase 4). K = Kiran ...1, R = Ravi ...2, M = Maya ...3, S = Sam ...4.
-- ---------------------------------------------------------------------------------------------
insert into public.takes (id, group_id, week_id, title_id, author_id, body, at_seconds, is_callout_answer, created_at) values
  ('66666666-0000-4000-8000-000000000001', '22222222-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001',
   '33333333-0000-4000-8000-000000000550', '11111111-0000-4000-8000-000000000002',
   'The twist is the least interesting thing about it.', 7920, false, now() - interval '15 days'),
  ('66666666-0000-4000-8000-000000000002', '22222222-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001',
   '33333333-0000-4000-8000-000000000550', '11111111-0000-4000-8000-000000000003',
   'It is a film that wants you to know how clever it is, every single minute.', null, true, now() - interval '15 days' + interval '2 hours'),
  ('66666666-0000-4000-8000-000000000003', '22222222-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001',
   '33333333-0000-4000-8000-000000000550', '11111111-0000-4000-8000-000000000001',
   'Helena Bonham Carter steals every scene she is in.', 1500, false, now() - interval '14 days'),
  ('66666666-0000-4000-8000-000000000004', '22222222-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000002',
   '33333333-0000-4000-8000-000000496243', '11111111-0000-4000-8000-000000000001',
   'The peach montage is the best edited sequence of the decade.', 2700, false, now() - interval '8 days'),
  ('66666666-0000-4000-8000-000000000005', '22222222-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000002',
   '33333333-0000-4000-8000-000000496243', '11111111-0000-4000-8000-000000000004',
   'The second half is better than the first.', 4800, false, now() - interval '7 days'),
  ('66666666-0000-4000-8000-000000000006', '22222222-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000003',
   '33333333-0000-4000-8000-000000000155', '11111111-0000-4000-8000-000000000001',
   'The pencil trick is the scariest scene in any superhero film.', 1100, false, now() - interval '1 day');
update public.callouts set answered_take_id = '66666666-0000-4000-8000-000000000002'
where week_id = '55555555-0000-4000-8000-000000000001' and profile_id = '11111111-0000-4000-8000-000000000003';

-- Slider answers: (take, member, step, reason)
insert into public.take_responses (take_id, profile_id, group_id, week_id, step, reason, updated_at)
select t.id, ('11111111-0000-4000-8000-00000000000' || x.who)::uuid, t.group_id, t.week_id, x.step, x.reason, t.created_at + interval '3 hours'
from (values
  (1, 1, 1, 'The IKEA bit is the real film.'),
  (1, 3, 2, null),
  (1, 4, -1, 'The twist is the whole point. Everything is built for it.'),
  (2, 2, -2, 'Clever is allowed!'),
  (2, 1, -1, null),
  (2, 4, 1, 'Fair. It does wink a lot.'),
  (3, 2, 2, 'Every single one.'),
  (3, 3, 1, null),
  (3, 4, 0, null),
  (4, 2, 2, null),
  (4, 3, 2, 'And the music under it.'),
  (4, 4, 1, null),
  (5, 1, -1, 'The first half is a perfect heist film.'),
  (5, 2, 1, 'Once the basement opens, it is a different film.'),
  (5, 3, -2, 'First half. Not close.')
) as x(take_n, who, step, reason)
join public.takes t on t.id = ('66666666-0000-4000-8000-00000000000' || x.take_n)::uuid;

insert into public.replies (id, group_id, week_id, take_id, parent_id, quoted_reply_id, depth, author_id, body, mentions, at_seconds, created_at) values
  ('77777777-0000-4000-8000-000000000001', '22222222-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001',
   '66666666-0000-4000-8000-000000000001', null, null, 0, '11111111-0000-4000-8000-000000000004',
   'Disagree. Rewatching it knowing the twist is a completely different film.', '{}', 7920, now() - interval '15 days' + interval '4 hours'),
  ('77777777-0000-4000-8000-000000000002', '22222222-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001',
   '66666666-0000-4000-8000-000000000001', '77777777-0000-4000-8000-000000000001', null, 1, '11111111-0000-4000-8000-000000000002',
   '@Sam different, yes. Better? Not sure.', array['11111111-0000-4000-8000-000000000004']::uuid[], null, now() - interval '15 days' + interval '5 hours'),
  ('77777777-0000-4000-8000-000000000003', '22222222-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001',
   '66666666-0000-4000-8000-000000000001', '77777777-0000-4000-8000-000000000002', null, 2, '11111111-0000-4000-8000-000000000004',
   'Better. Watch Norton in the car park scene again.', '{}', 7860, now() - interval '15 days' + interval '6 hours'),
  ('77777777-0000-4000-8000-000000000004', '22222222-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001',
   '66666666-0000-4000-8000-000000000001', null, null, 0, '11111111-0000-4000-8000-000000000001',
   'The performance holds it together either way.', '{}', null, now() - interval '14 days'),
  ('77777777-0000-4000-8000-000000000005', '22222222-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000002',
   '66666666-0000-4000-8000-000000000005', null, null, 0, '11111111-0000-4000-8000-000000000003',
   'The basement reveal is where it stops being fun, and that is the point. @Ravi agrees with me, he just does not know it.',
   array['11111111-0000-4000-8000-000000000002']::uuid[], 4500, now() - interval '6 days');
insert into public.attachments (group_id, week_id, reply_id, kind, payload) values
  ('22222222-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001', '77777777-0000-4000-8000-000000000004',
   'person', '{"name": "Edward Norton", "character": "The Narrator", "profilePath": null}');

insert into public.reactions (profile_id, target_type, target_id, group_id, week_id, emoji)
select ('11111111-0000-4000-8000-00000000000' || x.who)::uuid, x.kind, x.target::uuid, '22222222-0000-4000-8000-000000000001', x.week::uuid, x.emoji
from (values
  (1, 'take', '66666666-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001', '🔥'),
  (3, 'take', '66666666-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001', '🔥'),
  (4, 'take', '66666666-0000-4000-8000-000000000002', '55555555-0000-4000-8000-000000000001', '😂'),
  (2, 'take', '66666666-0000-4000-8000-000000000004', '55555555-0000-4000-8000-000000000002', '❤️'),
  (3, 'take', '66666666-0000-4000-8000-000000000004', '55555555-0000-4000-8000-000000000002', '🍿'),
  (2, 'reply', '77777777-0000-4000-8000-000000000003', '55555555-0000-4000-8000-000000000001', '👍')
) as x(who, kind, target, week, emoji);

-- Sam's change of mind on Fight Club (4 to 3.5) was Maya's doing: one persuasion point.
insert into public.persuasion_credits (group_id, week_id, mind_change_id, profile_id, credited_profile_id, take_id)
select group_id, week_id, id, profile_id, '11111111-0000-4000-8000-000000000003', '66666666-0000-4000-8000-000000000002'
from public.mind_changes where week_id = '55555555-0000-4000-8000-000000000001' and profile_id = '11111111-0000-4000-8000-000000000004';

-- Making Of links. Previews are what the unfurl route would have stored.
insert into public.links (id, group_id, title_id, url, normalized_url, tag, note, contains_spoilers, preview, shared_by, pinned_at, created_at) values
  ('88888888-0000-4000-8000-000000000001', '22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000496243',
   'https://www.youtube.com/watch?v=PhPROyE0OaM', 'https://youtube.com/watch?v=PhPROyE0OaM', 'interview',
   'Bong Joon-ho on staircases. Watch after, not before.', true,
   '{"site": "YouTube", "title": "Bong Joon Ho breaks down the Parasite house", "image": "https://i.ytimg.com/vi/PhPROyE0OaM/hqdefault.jpg"}',
   '11111111-0000-4000-8000-000000000002', null, now() - interval '9 days'),
  ('88888888-0000-4000-8000-000000000002', '22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000496243',
   'https://example.com/parasite-set-design', 'https://example.com/parasite-set-design', 'bts',
   'The whole house was a set. All of it.', false,
   '{"site": "example.com", "title": "How the Parasite house was built from nothing"}',
   '11111111-0000-4000-8000-000000000003', now() - interval '8 days', now() - interval '9 days' + interval '1 hour'),
  ('88888888-0000-4000-8000-000000000003', '22222222-0000-4000-8000-000000000001', '33333333-0000-4000-8000-000000000550',
   'https://example.com/fight-club-ikea', 'https://example.com/fight-club-ikea', 'trivia',
   null, false, '{"site": "example.com", "title": "Every hidden Tyler frame, found"}',
   '11111111-0000-4000-8000-000000000001', null, now() - interval '16 days');
insert into public.link_sharers (link_id, profile_id, group_id) values
  ('88888888-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000004', '22222222-0000-4000-8000-000000000001');
insert into public.link_likes (link_id, profile_id, group_id) values
  ('88888888-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000001', '22222222-0000-4000-8000-000000000001'),
  ('88888888-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000003', '22222222-0000-4000-8000-000000000001'),
  ('88888888-0000-4000-8000-000000000002', '11111111-0000-4000-8000-000000000001', '22222222-0000-4000-8000-000000000001');

-- Office Film Club stays paused, so the clock leaves it alone in the demo.
update public.groups set paused = true where id = '22222222-0000-4000-8000-000000000002';
