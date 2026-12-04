-- Phase 4: Discussion. The gate (watched, and own rating or revealed), takes and the slider,
-- split score, replies two levels deep, mentions, reactions, attachments, deleting, the
-- call-out answer, the changed-my-mind credit, and Making Of links (PRD 8.9 to 8.14).
begin;
\ir _fixtures.psql
select plan(77);

insert into public.profiles (id, display_name) values ('e1000000-0000-0000-0000-00000000000e', 'Erin');
insert into public.profile_sessions (auth_uid, profile_id) values
  ('e0000000-0000-0000-0000-00000000000e', 'e1000000-0000-0000-0000-00000000000e');
insert into public.memberships (group_id, profile_id, role) values
  ('aa000000-0000-0000-0000-0000000000aa', 'e1000000-0000-0000-0000-00000000000e', 'member');

insert into public.titles (id, tmdb_id, title, year, runtime) values
  ('7d000000-0000-0000-0000-000000000001', 920001, 'Heat', 1995, 170);
insert into public.group_titles (group_id, title_id) values
  ('aa000000-0000-0000-0000-0000000000aa', '7d000000-0000-0000-0000-000000000001');

insert into public.weeks (id, group_id, number, status, size_preset, pick_mode, vote_mode, reveal_rule,
  scheduled_start, week_start_at, picks_close_at, vote_close_at, reveal_at, winner_title_id, winner_method)
values ('5d000000-0000-0000-0000-000000000001', 'aa000000-0000-0000-0000-0000000000aa', 1, 'watching',
  'small', 'everyone', 'ranked', 'all_or_deadline', now() - interval '3 days', now() - interval '3 days',
  now() - interval '2 days', now() - interval '1 day', now() + interval '4 days',
  '7d000000-0000-0000-0000-000000000001', 'vote');

-- Alice watched and rated; Bob watched only; Erin has not watched.
insert into public.watch_log (profile_id, title_id) values
  ('a1000000-0000-0000-0000-00000000000a', '7d000000-0000-0000-0000-000000000001'),
  ('b1000000-0000-0000-0000-00000000000b', '7d000000-0000-0000-0000-000000000001');
insert into public.ratings (profile_id, title_id, score) values
  ('a1000000-0000-0000-0000-00000000000a', '7d000000-0000-0000-0000-000000000001', 4);

create function tests.as_(p text) returns void language sql as $$
  select tests.login(case p when 'alice' then 'a0000000-0000-0000-0000-00000000000a'::uuid
    when 'bob' then 'b0000000-0000-0000-0000-00000000000b'::uuid
    when 'carol' then 'c0000000-0000-0000-0000-00000000000c'::uuid
    else 'e0000000-0000-0000-0000-00000000000e'::uuid end);
$$;
grant execute on all functions in schema tests to authenticated;

-- The gate before the reveal ----------------------------------------------------------------------
select tests.as_('alice');
select ok(private.can_discuss('5d000000-0000-0000-0000-000000000001'), 'watched and rated: in, before the reveal');
select lives_ok($$ select set_config('t.take1', public.post_take('5d000000-0000-0000-0000-000000000001',
  'Heat is a love story about two men who only meet once.', 5400)::text, true) $$, 'post a take with a timestamp');
select throws_ok($$ select public.post_take('5d000000-0000-0000-0000-000000000001', repeat('x', 201)) $$,
  'take_too_long', 'a take is 200 characters at most');
select throws_ok($$ select public.post_take('5d000000-0000-0000-0000-000000000001', 'Late', 170 * 60 + 1) $$,
  'bad_timestamp', 'a timestamp has to be inside the runtime');
select throws_ok($$ select public.respond_take(current_setting('t.take1')::uuid, 2) $$,
  'own_take', 'the author cannot move their own slider');
select lives_ok($$ select set_config('t.take2', public.post_take('5d000000-0000-0000-0000-000000000001',
  'The diner scene is the best scene of the decade.')::text, true) $$, 'a second take');
select lives_ok($$ select public.edit_take(current_setting('t.take2')::uuid, 'The diner scene is the best scene of the nineties.') $$,
  'edit a take nobody has answered yet');

select tests.as_('bob');
select ok(not private.can_discuss('5d000000-0000-0000-0000-000000000001'), 'watched, not rated, not revealed: out');
select is((select count(*)::int from public.takes), 0, 'and sees no takes');
select throws_ok($$ select public.post_take('5d000000-0000-0000-0000-000000000001', 'Hi') $$, 'not_yet', 'and cannot post');
select tests.as_('erin');
select is((select count(*)::int from public.takes), 0, 'not watched: sees no takes');

-- After the reveal --------------------------------------------------------------------------------
select tests.logout();
update public.weeks set status = 'revealed', revealed_at = now() where id = '5d000000-0000-0000-0000-000000000001';

select tests.as_('bob');
select ok(private.can_discuss('5d000000-0000-0000-0000-000000000001'), 'revealed and watched: in without a rating');
select is((select count(*)::int from public.takes), 2, 'Bob sees both takes now');
select lives_ok($$ select public.respond_take(current_setting('t.take1')::uuid, -2, 'It is a heist film.') $$, 'strongly disagree with a reason');
select throws_ok($$ select public.respond_take(current_setting('t.take1')::uuid, 1, repeat('r', 141)) $$,
  'reason_too_long', 'a reason is 140 characters at most');
select lives_ok($$ select public.respond_take(current_setting('t.take2')::uuid, 0, 'ignored') $$, 'unsure');
select is((select reason from public.take_responses where take_id = current_setting('t.take2')::uuid), null,
  'unsure keeps no reason');
select throws_ok($$ select public.respond_take(current_setting('t.take1')::uuid, 3) $$, 'bad_step', 'five steps only');

select tests.as_('erin');
select is((select count(*)::int from public.takes), 0, 'revealed but not watched: still out');
select throws_ok($$ select public.respond_take(current_setting('t.take1')::uuid, 1) $$, 'not_yet', 'and cannot answer');
select tests.as_('carol');
select is((select count(*)::int from public.takes), 0, 'another group sees nothing');
select is((select count(*)::int from public.take_responses), 0, 'nor the responses');

select tests.as_('alice');
select throws_ok($$ select public.edit_take(current_setting('t.take1')::uuid, 'Changed') $$, 'locked',
  'a take locks once it has a response');
select is((select count(*)::int from public.take_responses where take_id = current_setting('t.take1')::uuid), 1,
  'Alice sees the response to her take');

-- Split score (8.9) --------------------------------------------------------------------------------
select is(private.split_score(2, 2, 4), 1.000, 'even split scores 1');
select is(private.split_score(2, 1, 3), 0.667, 'two against one');
select is(private.split_score(3, 0, 3), 0.000, 'one-sided scores 0');
select is(private.split_score(1, 1, 2), null, 'fewer than 3 responses: no score');
select is(private.split_score(0, 0, 3), null, 'only unsure: no score');

-- Replies, two levels, then flattened with a quote (8.13) -----------------------------------------
select tests.as_('bob');
select lives_ok($$ select set_config('t.r0', public.post_reply(current_setting('t.take1')::uuid,
  '@Alice it is a heist film first.', null, null, array['a1000000-0000-0000-0000-00000000000a', 'c1000000-0000-0000-0000-00000000000c']::uuid[])::text, true) $$,
  'reply to a take');
select is((select mentions from public.replies where id = current_setting('t.r0')::uuid),
  array['a1000000-0000-0000-0000-00000000000a']::uuid[], 'mentions keep only members of the group');
select tests.as_('alice');
select lives_ok($$ select set_config('t.r1', public.post_reply(current_setting('t.take1')::uuid, 'Watch it again.',
  current_setting('t.r0')::uuid)::text, true) $$, 'reply to a reply');
select tests.as_('bob');
select lives_ok($$ select set_config('t.r2', public.post_reply(current_setting('t.take1')::uuid, 'I have, twice.',
  current_setting('t.r1')::uuid)::text, true) $$, 'reply two levels down');
select tests.as_('alice');
select lives_ok($$ select set_config('t.r3', public.post_reply(current_setting('t.take1')::uuid, 'Third time then.',
  current_setting('t.r2')::uuid)::text, true) $$, 'reply three levels down');
select is((select array[depth::text, parent_id::text, quoted_reply_id::text] from public.replies where id = current_setting('t.r3')::uuid),
  array['2', current_setting('t.r1'), current_setting('t.r2')], 'deeper replies flatten to level 2 with a quote');
select lives_ok($$ select public.edit_reply(current_setting('t.r3')::uuid, 'Third time, then.') $$, 'edit within 15 minutes');
select tests.logout();
update public.replies set created_at = now() - interval '16 minutes' where id = current_setting('t.r3')::uuid;
select tests.as_('alice');
select throws_ok($$ select public.edit_reply(current_setting('t.r3')::uuid, 'Too late') $$, 'edit_window',
  'not after 15 minutes');
select tests.as_('bob');
select throws_ok($$ select public.edit_reply(current_setting('t.r1')::uuid, 'Mine now') $$, 'not_found',
  'only the author edits');

-- Reactions and attachments ------------------------------------------------------------------------
select lives_ok($$ select public.react('take', current_setting('t.take1')::uuid, '🔥') $$, 'react');
select lives_ok($$ select public.react('take', current_setting('t.take1')::uuid, '😂') $$, 'change the reaction');
select is((select count(*)::int from public.reactions where target_id = current_setting('t.take1')::uuid), 1,
  'one reaction per person per post');
select throws_ok($$ select public.react('take', current_setting('t.take1')::uuid, '💩') $$, '23514', null,
  'only the set of 6');
select throws_ok($$ select public.post_reply(current_setting('t.take1')::uuid, 'Look', null, null, '{}',
  '[{"kind":"image","path":"aa000000-0000-0000-0000-0000000000aa/a0000000-0000-0000-0000-00000000000a/x.jpg"}]') $$,
  'bad_attachment', 'an image has to be your own upload');
select lives_ok($$ select public.post_reply(current_setting('t.take1')::uuid, 'Look at him here', null, 600, '{}',
  '[{"kind":"person","name":"Al Pacino","character":"Vincent Hanna"},{"kind":"link","url":"https://example.com/heat"}]') $$,
  'a reply with a person and a link');
select is((select count(*)::int from public.attachments), 2, 'attachments are readable past the gate');
select tests.as_('erin');
select is((select count(*)::int from public.attachments) + (select count(*)::int from public.replies)
  + (select count(*)::int from public.reactions), 0, 'and hidden from anyone outside it');

-- Writing is only through the RPCs ------------------------------------------------------------------
select tests.as_('bob');
select throws_ok($$ insert into public.takes (group_id, week_id, title_id, author_id, body)
  values ('aa000000-0000-0000-0000-0000000000aa', '5d000000-0000-0000-0000-000000000001',
  '7d000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-00000000000a', 'Forged') $$,
  '42501', null, 'no direct inserts');

-- Deleting (PLAN 3.2) ----------------------------------------------------------------------------
select tests.as_('alice');
select lives_ok($$ select public.delete_take(current_setting('t.take1')::uuid) $$, 'delete an answered take');
select is((select array[body, (deleted_at is not null)::text] from public.takes where id = current_setting('t.take1')::uuid),
  array['', 'true'], 'it stays as "Deleted by author" with no text');
select lives_ok($$ select set_config('t.take3', public.post_take('5d000000-0000-0000-0000-000000000001', 'Nobody will answer this')::text, true) $$,
  'post another');
select lives_ok($$ select public.delete_take(current_setting('t.take3')::uuid) $$, 'delete it');
select is((select count(*)::int from public.takes where id = current_setting('t.take3')::uuid), 0, 'unanswered takes go entirely');

-- The call-out answer (8.11) ------------------------------------------------------------------------
select tests.logout();
insert into public.callouts (group_id, week_id, profile_id, score, others_average)
values ('aa000000-0000-0000-0000-0000000000aa', '5d000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-00000000000b', 1.5, 4);
select tests.as_('bob');
select lives_ok($$ select set_config('t.ctake', public.post_take('5d000000-0000-0000-0000-000000000001',
  'Pretty, long, and nobody in it is a person.', null, '[]', true)::text, true) $$, 'answer a call-out with a take');
select is((select answered_take_id::text from public.callouts where profile_id = 'b1000000-0000-0000-0000-00000000000b'),
  current_setting('t.ctake'), 'the call-out points at the take');
select ok((select is_callout_answer from public.takes where id = current_setting('t.ctake')::uuid), 'and the take is marked');
select throws_ok($$ select public.post_take('5d000000-0000-0000-0000-000000000001', 'Again', null, '[]', true) $$,
  'no_callout', 'once per call-out');

-- Changed my mind (8.12) ------------------------------------------------------------------------------
select throws_ok($$ select public.credit_mind_change('5d000000-0000-0000-0000-000000000001', current_setting('t.take2')::uuid) $$,
  'no_change', 'no credit without a change of mind');
select tests.logout();
insert into public.mind_changes (group_id, week_id, profile_id, from_score, to_score)
values ('aa000000-0000-0000-0000-0000000000aa', '5d000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-00000000000b', 1.5, 3);
select tests.as_('bob');
select throws_ok($$ select public.credit_mind_change('5d000000-0000-0000-0000-000000000001', current_setting('t.ctake')::uuid) $$,
  'own_post', 'not to yourself');
select lives_ok($$ select public.credit_mind_change('5d000000-0000-0000-0000-000000000001', current_setting('t.take2')::uuid) $$,
  'credit the take that changed your mind');
select is((select points from public.persuasion_points('aa000000-0000-0000-0000-0000000000aa')
  where profile_id = 'a1000000-0000-0000-0000-00000000000a'), 1, 'its author gets a persuasion point');
select throws_ok($$ select public.credit_mind_change('5d000000-0000-0000-0000-000000000001', null, current_setting('t.r1')::uuid) $$,
  'no_change', 'one credit per change');

-- Making Of links (8.14, 9.5) -------------------------------------------------------------------------
select is(private.normalize_url('https://youtu.be/abc123?si=XYZ'), 'https://youtube.com/watch?v=abc123', 'youtu.be links');
select is(private.normalize_url('https://www.YouTube.com/watch?v=abc123&feature=share&t=10'), 'https://youtube.com/watch?v=abc123',
  'YouTube links keep only the video');
select is(private.normalize_url('http://www.example.com/a/b/?utm_source=x&id=2&fbclid=9#top'), 'https://example.com/a/b?id=2',
  'tracking parameters, fragments and trailing slashes go');

select tests.as_('alice');
select lives_ok($$ select set_config('t.link', (public.share_link('aa000000-0000-0000-0000-0000000000aa',
  '7d000000-0000-0000-0000-000000000001', 'https://www.youtube.com/watch?v=abc123', 'interview', 'Mann on the diner scene') ->> 'id'), true) $$,
  'share a link (spoilers by default)');
select throws_ok($$ select public.share_link('aa000000-0000-0000-0000-0000000000aa', '7d000000-0000-0000-0000-000000000001',
  'https://example.com', null) $$, 'pick_a_tag', 'a tag is required');
select throws_ok($$ select public.like_link(current_setting('t.link')::uuid, true) $$, 'own_link', 'no liking your own link');

select tests.as_('bob');
select is(public.share_link('aa000000-0000-0000-0000-0000000000aa', '7d000000-0000-0000-0000-000000000001',
  'https://youtu.be/abc123?utm_source=whatsapp', 'clip') ->> 'merged', 'true', 'the same video merges into the card');
select is((select count(*)::int from public.link_sharers where link_id = current_setting('t.link')::uuid), 1, 'as "also shared by"');

select tests.as_('erin');
select is((select count(*)::int from public.links), 0, 'spoiler links are hidden until you have watched');
select is(public.spoiler_link_count('aa000000-0000-0000-0000-0000000000aa', '7d000000-0000-0000-0000-000000000001'), 1,
  'but you can see how many');
select lives_ok($$ select public.share_link('aa000000-0000-0000-0000-0000000000aa', '7d000000-0000-0000-0000-000000000001',
  'https://example.com/heat-trivia', 'trivia', null, false) $$, 'share a spoiler-free link');
select is((select count(*)::int from public.links), 1, 'spoiler-free links show to everyone');

select tests.as_('bob');
select throws_ok($$ select public.pin_link(current_setting('t.link')::uuid, true) $$, 'not_found', 'only admins pin');
select tests.as_('alice');
select lives_ok($$ select public.share_link('aa000000-0000-0000-0000-0000000000aa', '7d000000-0000-0000-0000-000000000001', 'https://a.example/1', 'article');
  select public.share_link('aa000000-0000-0000-0000-0000000000aa', '7d000000-0000-0000-0000-000000000001', 'https://a.example/2', 'article');
  select public.pin_link(id, true) from public.links where normalized_url in ('https://youtube.com/watch?v=abc123', 'https://a.example/1', 'https://a.example/2') $$,
  'an admin pins three');
select throws_ok($$ select public.pin_link(id, true) from public.links where normalized_url = 'https://example.com/heat-trivia' $$,
  'three_pins', 'but not a fourth');
select tests.as_('carol');
select is((select count(*)::int from public.links), 0, 'another group sees no links');

select * from finish();
rollback;
