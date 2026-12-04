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
-- Wishlist films are below. Weeks, picks, ratings and discussion history arrive with Phases 3 and 4.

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
