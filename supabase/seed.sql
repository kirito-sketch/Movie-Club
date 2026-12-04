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
-- Recommendations are below, then three chosen films (History) and this week, where it is
-- Sam's turn to choose. Kiran has rated The Dark Knight; Maya has watched it, not rated it.
-- Weeks 1 and 2 have takes, replies, reactions and Making Of links; Kiran has opened
-- the discussion of The Dark Knight with one take (anyone who has watched it can see it).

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

insert into public.activity (group_id, actor_id, kind, payload, created_at)
select w.group_id, w.added_by, 'wishlist_add',
       jsonb_build_object('item_id', w.id, 'title_id', w.title_id, 'pitch', w.pitch), w.created_at
from public.wishlist_items w;

-- ---------------------------------------------------------------------------------------------
-- Weeks, as the engine would have left them. Members take turns to choose: Ravi chose Fight
-- Club (week 1), Maya chose Parasite (week 2), Kiran chose The Dark Knight (week 3, Ravi's
-- recommendation). This is week 4 and it is Sam's turn to choose.
-- ---------------------------------------------------------------------------------------------

create temporary table seed_w (n int, id uuid, who int, film text);
insert into seed_w values
  (1, '55555555-0000-4000-8000-000000000001', 2, '000000000550'),
  (2, '55555555-0000-4000-8000-000000000002', 3, '000000496243'),
  (3, '55555555-0000-4000-8000-000000000003', 1, '000000000155'),
  (4, '55555555-0000-4000-8000-000000000004', 4, null);
alter table seed_w add column start_at timestamptz;
update seed_w set start_at = (private.local_week_start('Asia/Kolkata', 1::smallint, '00:00', now()) at time zone 'Asia/Kolkata')
  - make_interval(days => 7 * (4 - n));

insert into public.weeks (id, group_id, number, status, scheduled_start, week_start_at, chooser_id, chosen_by, chosen_at,
  winner_title_id, winner_method)
select id, '22222222-0000-4000-8000-000000000001', n, case when film is null then 'choosing' else 'watching' end,
  start_at, start_at, ('11111111-0000-4000-8000-00000000000' || who)::uuid,
  case when film is not null then ('11111111-0000-4000-8000-00000000000' || who)::uuid end,
  case when film is not null then start_at + interval '1 day' end,
  case when film is not null then ('33333333-0000-4000-8000-' || film)::uuid end,
  case when film is not null then 'turn' end
from seed_w;
update public.memberships m set last_pick_turn_at = w.start_at
from seed_w w
where m.group_id = '22222222-0000-4000-8000-000000000001' and m.profile_id = ('11111111-0000-4000-8000-00000000000' || w.who)::uuid;

-- Chosen films leave Recommendations.
update public.wishlist_items i set removed_at = w.start_at + interval '1 day'
from seed_w w
where i.group_id = '22222222-0000-4000-8000-000000000001' and w.film is not null
  and i.title_id = ('33333333-0000-4000-8000-' || w.film)::uuid;

-- Ratings and thoughts: (member, film, stars, thoughts, days ago). Kiran and Maya recommended
-- The Godfather and Pulp Fiction having already seen them; Sam wants to see Spirited Away.
create temporary table seed_r (who int, film text, score numeric, body text, ago int);
insert into seed_r values
  (1, '000000000550', 4, 'Holds up. The ending still lands, even when you know it.', 18),
  (2, '000000000550', 4.5, 'I have now seen it nine times. Ask me about the IKEA scene.', 18),
  (3, '000000000550', 2.5, 'Admired it more than I liked it. It is very pleased with itself.', 18),
  (4, '000000000550', 4, null, 18),
  (1, '000000496243', 5, 'The house is the best character in any film this year.', 11),
  (2, '000000496243', 4.5, 'The peach scene. That is all.', 11),
  (3, '000000496243', 5, 'Told you. Go in knowing nothing.', 11),
  (4, '000000496243', 4.5, 'Tonal whiplash in the best way.', 11),
  (1, '000000000155', 4.5, 'Wow, the truck flip. And the pencil.', 1),
  (1, '000000000238', 5, 'Michael at the restaurant. Watch his hands.', 30),
  (3, '000000000680', 4, 'Vincent and Mia win the twist contest, and the film knows it.', 25);
insert into public.watch_log (profile_id, title_id, watched_at, via_group_id)
select ('11111111-0000-4000-8000-00000000000' || r.who)::uuid, ('33333333-0000-4000-8000-' || r.film)::uuid,
  now() - make_interval(days => r.ago), '22222222-0000-4000-8000-000000000001'
from seed_r r;
-- Maya has watched The Dark Knight and not rated it yet.
insert into public.watch_log (profile_id, title_id, watched_at, via_group_id) values
  ('11111111-0000-4000-8000-000000000003', '33333333-0000-4000-8000-000000000155', now() - interval '6 hours', '22222222-0000-4000-8000-000000000001');
insert into public.ratings (profile_id, title_id, score, updated_at)
select ('11111111-0000-4000-8000-00000000000' || r.who)::uuid, ('33333333-0000-4000-8000-' || r.film)::uuid, r.score,
  now() - make_interval(days => r.ago)
from seed_r r;
insert into public.rating_versions (profile_id, title_id, score, created_at)
select profile_id, title_id, score, updated_at from public.ratings;
insert into public.thoughts (group_id, title_id, profile_id, body, created_at, updated_at)
select '22222222-0000-4000-8000-000000000001', ('33333333-0000-4000-8000-' || r.film)::uuid,
  ('11111111-0000-4000-8000-00000000000' || r.who)::uuid, r.body, now() - make_interval(days => r.ago), now() - make_interval(days => r.ago)
from seed_r r where r.body is not null;

-- One change of mind: Sam, Fight Club, 4 to 3.5.
update public.ratings set score = 3.5, updated_at = now() - interval '12 days'
where profile_id = '11111111-0000-4000-8000-000000000004' and title_id = '33333333-0000-4000-8000-000000000550';
insert into public.rating_versions (profile_id, title_id, score, created_at) values
  ('11111111-0000-4000-8000-000000000004', '33333333-0000-4000-8000-000000000550', 3.5, now() - interval '12 days');
insert into public.mind_changes (group_id, week_id, profile_id, from_score, to_score, created_at) values
  ('22222222-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001', '11111111-0000-4000-8000-000000000004', 4, 3.5, now() - interval '12 days');

insert into public.activity (group_id, actor_id, kind, payload, created_at)
select '22222222-0000-4000-8000-000000000001', w.chosen_by, 'week_winner',
  jsonb_build_object('week_id', w.id, 'number', w.number, 'title_id', w.winner_title_id, 'method', 'turn'), w.chosen_at
from public.weeks w where w.group_id = '22222222-0000-4000-8000-000000000001' and w.status = 'watching';

-- ---------------------------------------------------------------------------------------------
-- Discussion (Phase 4). K = Kiran ...1, R = Ravi ...2, M = Maya ...3, S = Sam ...4.
-- ---------------------------------------------------------------------------------------------
insert into public.takes (id, group_id, week_id, title_id, author_id, body, at_seconds, is_callout_answer, created_at) values
  ('66666666-0000-4000-8000-000000000001', '22222222-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001',
   '33333333-0000-4000-8000-000000000550', '11111111-0000-4000-8000-000000000002',
   'The twist is the least interesting thing about it.', 7920, false, now() - interval '15 days'),
  ('66666666-0000-4000-8000-000000000002', '22222222-0000-4000-8000-000000000001', '55555555-0000-4000-8000-000000000001',
   '33333333-0000-4000-8000-000000000550', '11111111-0000-4000-8000-000000000003',
   'It is a film that wants you to know how clever it is, every single minute.', null, false, now() - interval '15 days' + interval '2 hours'),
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
