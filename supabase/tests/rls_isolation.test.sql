-- A member of group A can never read or change group B, and non-members see nothing.
begin;
\ir _fixtures.psql
select plan(26);

-- Alice, owner of A ---------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-00000000000a');

select results_eq($$ select name from public.groups $$, array['Group A'], 'Alice sees only group A');
select is((select count(*)::int from public.memberships where group_id = 'bb000000-0000-0000-0000-0000000000bb'), 0,
  'Alice cannot read group B memberships');
select is((select count(*)::int from public.invites where group_id = 'bb000000-0000-0000-0000-0000000000bb'), 0,
  'Alice cannot read group B invite codes');
select is((select count(*)::int from public.invites), 1, 'Alice (admin) sees group A codes');
select results_eq($$ select display_name from public.profiles order by 1 $$, array['Alice', 'Bob'],
  'Alice sees herself and Bob, never Carol');

update public.groups set name = 'Hijacked' where id = 'bb000000-0000-0000-0000-0000000000bb';
select tests.logout();
select is((select name from public.groups where id = 'bb000000-0000-0000-0000-0000000000bb'), 'Group B',
  'Alice cannot rename group B');
select tests.login('a0000000-0000-0000-0000-00000000000a');

select throws_ok($$ select public.create_invite('bb000000-0000-0000-0000-0000000000bb', 'Spy') $$,
  '42501', 'not_member', 'Alice cannot create codes for group B');
select throws_ok($$ select public.remove_member('bb000000-0000-0000-0000-0000000000bb', 'c1000000-0000-0000-0000-00000000000c') $$,
  '42501', 'not_admin', 'Alice cannot remove members of group B');
select throws_ok($$ insert into public.memberships (group_id, profile_id) values ('bb000000-0000-0000-0000-0000000000bb', 'a1000000-0000-0000-0000-00000000000a') $$,
  '42501', null, 'Alice cannot insert herself into group B');
select throws_ok($$ select public.check_invite('token-b', 'BBBBBB') $$,
  '42501', null, 'Clients cannot call the server-only code check');
select throws_ok($$ select public.redeem_invite('token-b', 'BBBBBB', auth.uid()) $$,
  '42501', null, 'Clients cannot redeem codes without the server route');
select throws_ok($$ update public.groups set invite_token = 'mine' where id = 'aa000000-0000-0000-0000-0000000000aa' $$,
  '42501', null, 'Even an owner cannot set the invite token directly');
select is((select count(*)::int from public.device_codes), 0, 'device codes are never readable');

-- Bob, member of A ----------------------------------------------------------
select tests.login('b0000000-0000-0000-0000-00000000000b');
select is((select count(*)::int from public.invites), 0, 'Bob (member) sees no codes he did not make');
update public.groups set name = 'Bob was here' where id = 'aa000000-0000-0000-0000-0000000000aa';
select throws_ok($$ select public.create_invite('aa000000-0000-0000-0000-0000000000aa', 'Friend') $$,
  '42501', 'not_allowed', 'Bob cannot make codes while member invites are off');
select throws_ok($$ select public.remove_member('aa000000-0000-0000-0000-0000000000aa', 'a1000000-0000-0000-0000-00000000000a') $$,
  '42501', 'not_admin', 'Bob cannot remove the owner');
select is((select count(*)::int from public.blocks), 0, 'Bob cannot read the block list');

select tests.logout();
select is((select name from public.groups where id = 'aa000000-0000-0000-0000-0000000000aa'), 'Group A',
  'A member cannot change group settings');
update public.groups set member_invites = true where id = 'aa000000-0000-0000-0000-0000000000aa';

select tests.login('b0000000-0000-0000-0000-00000000000b');
select isnt((public.create_invite('aa000000-0000-0000-0000-0000000000aa', 'Friend')).code, null,
  'With member invites on, Bob can make a code');
select is((select count(*)::int from public.invites), 1, 'Bob sees only the code he made');

-- Carol, owner of B ----------------------------------------------------------
select tests.login('c0000000-0000-0000-0000-00000000000c');
select results_eq($$ select name from public.groups $$, array['Group B'], 'Carol sees only group B');
select results_eq($$ select display_name from public.profiles $$, array['Carol'], 'Carol sees no one from group A');

-- Dave: signed in, no profile ----------------------------------------------------------
select tests.login('d0000000-0000-0000-0000-00000000000d');
select is((select count(*)::int from public.groups), 0, 'A session without a profile sees no groups');
select throws_ok($$ select public.create_group('Mine') $$, '42501', 'no_profile', 'No profile, no group');

-- Anonymous (not signed in) -------------------------------------------------------------
select tests.logout();
set local role anon;
select throws_ok($$ select * from public.groups $$, '42501', null, 'The anon role cannot read groups at all');
select throws_ok($$ select public.create_profile('Eve') $$, '42501', null, 'The anon role cannot call functions');
reset role;

select * from finish();
rollback;
