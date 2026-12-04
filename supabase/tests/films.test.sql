-- Phase 2: catalogue, Recommendations, covers and isolation between groups (PRD 7.6, 7.7, 14; D76).
begin;
\ir _fixtures.psql
select plan(25);

insert into public.titles (id, tmdb_id, title, year) values
  ('7a000000-0000-0000-0000-000000000001', 900155, 'The Dark Knight', 2008),
  ('7a000000-0000-0000-0000-000000000002', 900336, 'Interstellar', 2014);

-- The catalogue -----------------------------------------------------------------------------
select tests.login('b0000000-0000-0000-0000-00000000000b');
select is((select count(*)::int from public.titles where id::text like '7a000000%'), 2, 'any signed-in person can read the catalogue');
select throws_ok($$insert into public.titles (tmdb_id, title) values (1, 'Mine')$$, '42501', null,
  'members cannot write to the catalogue');

-- Recommending ---------------------------------------------------------------------------------
select is(public.recommend('aa000000-0000-0000-0000-0000000000aa', '7a000000-0000-0000-0000-000000000001', ' Watch it loud ', null, null, '#112233') ->> 'status',
  'ok', 'Bob recommends The Dark Knight, wanting to see it');
select is((select pitch from public.wishlist_items where title_id = '7a000000-0000-0000-0000-000000000001'), 'Watch it loud',
  'why watch it is trimmed');
select is((select recommended_by from public.group_titles where title_id = '7a000000-0000-0000-0000-000000000001'),
  'b1000000-0000-0000-0000-00000000000b'::uuid, 'Bob is the recommender of the group''s copy');
select is((select count(*)::int from public.activity where kind = 'wishlist_add'), 1, 'the group sees an activity line');
select throws_ok($$select public.recommend('aa000000-0000-0000-0000-0000000000aa', '7a000000-0000-0000-0000-000000000002', repeat('x', 281))$$,
  '22023', 'why_too_long', 'why watch it is 280 characters at most');
select throws_ok($$select public.recommend('bb000000-0000-0000-0000-0000000000bb', '7a000000-0000-0000-0000-000000000002')$$,
  '42501', 'not_a_member', 'nobody recommends to another group');

-- Alice has seen it: recommending it again keeps Bob's card and saves her stars.
select tests.login('a0000000-0000-0000-0000-00000000000a');
select is(public.recommend('aa000000-0000-0000-0000-0000000000aa', '7a000000-0000-0000-0000-000000000001', null, 4.5, 'The pencil.') ->> 'added_by',
  'Bob', 'recommending it again says who recommended it first');
select is((select count(*)::int from public.wishlist_items where removed_at is null), 1, 'and adds no second card');
select is((select score from public.ratings where title_id = '7a000000-0000-0000-0000-000000000001'), 4.5, 'but her stars are saved');
select tests.login('b0000000-0000-0000-0000-00000000000b');
select is((select score from public.ratings where title_id = '7a000000-0000-0000-0000-000000000001'), 4.5,
  'Bob sees her stars straight away');

-- Group B sees none of it -------------------------------------------------------------------------
select tests.login('c0000000-0000-0000-0000-00000000000c');
select is((select count(*)::int from public.wishlist_items), 0, 'group B cannot read group A''s Wishlist');
select is((select count(*)::int from public.group_titles), 0, 'group B cannot read group A''s books');
select is((select count(*)::int from public.ratings), 0, 'group B cannot read group A''s stars');
select is((select count(*)::int from public.activity), 0, 'group B cannot read group A''s activity');
select throws_ok($$select public.edit_recommendation((select id from public.wishlist_items limit 1), 'Mine now')$$, 'P0002', null,
  'group B cannot edit a recommendation it cannot see');

-- Covers ---------------------------------------------------------------------------------------
select tests.login('b0000000-0000-0000-0000-00000000000b');
select lives_ok($$select public.set_cover('aa000000-0000-0000-0000-0000000000aa', '7a000000-0000-0000-0000-000000000001',
  'tmdb_backdrop', '/backdrop.jpg', 'house', null, 3::smallint, 'top', 'light', '#445566')$$, 'the recommender changes the cover');
select is((select changed_by from public.group_titles where title_id = '7a000000-0000-0000-0000-000000000001'),
  'b1000000-0000-0000-0000-00000000000b'::uuid, 'the change is credited ("Cover by Bob")');
select throws_ok($$select public.set_cover('aa000000-0000-0000-0000-0000000000aa', '7a000000-0000-0000-0000-000000000001',
  'tmdb_poster', 'javascript:alert(1)')$$, '23514', null, 'only TMDB image paths are accepted');
select lives_ok($$select public.set_cover('aa000000-0000-0000-0000-0000000000aa', '7a000000-0000-0000-0000-000000000001')$$,
  'Use the original');
select ok((select changed_by is null and cover_source = 'tmdb_poster' and logo_source = 'tmdb_logo'
  from public.group_titles where title_id = '7a000000-0000-0000-0000-000000000001'), 'the original cover is back');

-- Removing -----------------------------------------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-00000000000a');
select lives_ok($$select public.recommend('aa000000-0000-0000-0000-0000000000aa', '7a000000-0000-0000-0000-000000000002')$$,
  'Alice recommends Interstellar');
select tests.login('b0000000-0000-0000-0000-00000000000b');
select throws_ok($$select public.remove_wishlist_item((select id from public.wishlist_items where title_id = '7a000000-0000-0000-0000-000000000002'))$$,
  '42501', 'not_allowed', 'a member cannot remove someone else''s item');
select tests.login('a0000000-0000-0000-0000-00000000000a');
select public.remove_wishlist_item((select id from public.wishlist_items where title_id = '7a000000-0000-0000-0000-000000000001'));
select is((select count(*)::int from public.activity
  where payload ->> 'title_id' = '7a000000-0000-0000-0000-000000000001'), 0,
  'an admin removes Bob''s item and its activity line goes with it');

select * from finish();
rollback;
