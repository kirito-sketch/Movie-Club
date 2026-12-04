-- Personal codes (PRD 8.2), device and recovery codes (7.2), roles and leaving (3, 8.19).
begin;
\ir _fixtures.psql
select plan(39);

-- Code shape ------------------------------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-00000000000a');
create temp table made on commit drop as
  select * from public.create_invite('aa000000-0000-0000-0000-0000000000aa', 'Ravi');
grant select on made to authenticated, service_role;
select matches((select code from made), '^[ABCDEFGHJKLMNPQRSTUVWXYZ2-9]{6}$', 'codes are 6 characters without look-alikes');
select ok((select expires_at between now() + interval '47 hours 59 minutes' and now() + interval '48 hours 1 minute' from made),
  'codes expire after 48 hours by default');
select ok((select count(*) = 0 from (select private.random_code(6) c from generate_series(1, 2000)) s where c ~ '[01IO]'),
  '2000 generated codes never contain 0, O, 1 or I');

-- Redeeming as the server ---------------------------------------------------------------------
select tests.logout();
set local role service_role;

select is(public.check_invite('token-a', 'ZZZZZZ') ->> 'status', 'wrong', 'a wrong code says wrong');
select is(public.check_invite('no-such-token', 'AAAAAA') ->> 'status', 'no_group', 'an unknown link says so');
select is(public.check_invite('token-a', 'BBBBBB') ->> 'status', 'wrong', 'a code from another group does not work here');
select is(public.check_invite('token-a', ' aaaaaa ') ->> 'status', 'ok', 'codes ignore case and spaces');
select is(public.redeem_invite('token-a', 'AAAAAA', 'd0000000-0000-0000-0000-00000000000d') ->> 'status', 'needs_profile',
  'a new device must give a name');
select is(public.redeem_invite('token-a', 'AAAAAA', 'd0000000-0000-0000-0000-00000000000d', 'Dave', 'not-mine/x.jpg') ->> 'status',
  'bad_avatar_path', 'an avatar must live in the device''s own folder');
select is(public.redeem_invite('token-a', 'AAAAAA', 'd0000000-0000-0000-0000-00000000000d', 'Dave') ->> 'status', 'ok',
  'a valid code lets Dave in');
select is((select status from public.invites where code = 'AAAAAA'), 'used', 'the code is now used');
select is(public.redeem_invite('token-a', 'AAAAAA', 'e0000000-0000-0000-0000-00000000000e', 'Eve') ->> 'status', 'used',
  'a used code cannot be used again');
select is((select count(*)::int from public.profile_sessions where auth_uid = 'e0000000-0000-0000-0000-00000000000e'), 0,
  'a failed redeem creates no profile');

update public.invites set expires_at = now() - interval '1 minute' where code = (select code from made);
select is(public.check_invite('token-a', (select code from made)) ->> 'status', 'expired', 'an expired code says expired');
update public.invites set expires_at = now() + interval '1 hour', status = 'revoked' where code = (select code from made);
select is(public.check_invite('token-a', (select code from made)) ->> 'status', 'revoked', 'a revoked code says revoked');
reset role;

-- Already a member: goes straight in, keeps the code --------------------------------------------------
insert into public.invites (group_id, code, made_for, created_by, expires_at)
values ('aa000000-0000-0000-0000-0000000000aa', 'CCCCCC', 'Someone', 'a1000000-0000-0000-0000-00000000000a', now() + interval '1 day');
set local role service_role;
select is(public.redeem_invite('token-a', 'CCCCCC', 'b0000000-0000-0000-0000-00000000000b') ->> 'status', 'already_member',
  'an existing member is sent to the group');
select is((select status from public.invites where code = 'CCCCCC'), 'waiting', 'and the code stays unused');
reset role;

-- Member cap ------------------------------------------------------------------------------------------
update public.groups set member_cap = 3 where id = 'aa000000-0000-0000-0000-0000000000aa';
select tests.login('a0000000-0000-0000-0000-00000000000a');
select throws_ok($$ select public.create_invite('aa000000-0000-0000-0000-0000000000aa', 'One more') $$,
  'P0001', 'group_full', 'a full group cannot make new codes');
select tests.logout();
set local role service_role;
select is(public.check_invite('token-a', 'CCCCCC') ->> 'status', 'full', 'and waiting codes say the group is full');
reset role;
update public.groups set member_cap = null where id = 'aa000000-0000-0000-0000-0000000000aa';

-- Removing and blocking ------------------------------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-00000000000a');
select lives_ok($$ select public.remove_member('aa000000-0000-0000-0000-0000000000aa', 'b1000000-0000-0000-0000-00000000000b') $$,
  'the owner removes Bob');
select tests.login('b0000000-0000-0000-0000-00000000000b');
select is((select count(*)::int from public.groups), 0, 'a removed member loses access at once');
select tests.logout();
set local role service_role;
select is(public.redeem_invite('token-a', 'CCCCCC', 'b0000000-0000-0000-0000-00000000000b') ->> 'status', 'blocked',
  'a removed member cannot rejoin with a code');
reset role;
select tests.login('a0000000-0000-0000-0000-00000000000a');
select lives_ok($$ select public.unblock_member('aa000000-0000-0000-0000-0000000000aa', 'b1000000-0000-0000-0000-00000000000b') $$,
  'an admin unblocks Bob');
select tests.logout();
set local role service_role;
select is(public.redeem_invite('token-a', 'CCCCCC', 'b0000000-0000-0000-0000-00000000000b') ->> 'status', 'ok',
  'after unblocking, Bob can rejoin');
reset role;

-- Roles ------------------------------------------------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-00000000000a');
select lives_ok($$ select public.set_member_role('aa000000-0000-0000-0000-0000000000aa', 'b1000000-0000-0000-0000-00000000000b', 'admin') $$,
  'the owner promotes Bob');
select tests.login('b0000000-0000-0000-0000-00000000000b');
select throws_ok($$ select public.remove_member('aa000000-0000-0000-0000-0000000000aa', 'a1000000-0000-0000-0000-00000000000a') $$,
  '42501', 'cannot_remove', 'an admin cannot remove the owner');
select throws_ok($$ select public.set_member_role('aa000000-0000-0000-0000-0000000000aa', (select profile_id from public.profile_sessions where auth_uid = 'd0000000-0000-0000-0000-00000000000d'), 'admin') $$,
  '42501', 'not_owner', 'only the owner promotes');

-- Device codes -----------------------------------------------------------------------------------------
select tests.login('a0000000-0000-0000-0000-00000000000a');
create temp table dc on commit drop as select public.create_device_code() as r;
grant select on dc to service_role;
select matches((select r ->> 'code' from dc), '^[ABCDEFGHJKLMNPQRSTUVWXYZ2-9]{8}$', 'device codes are 8 characters');
select tests.logout();
insert into auth.users (id, aud, role, is_anonymous) values ('f0000000-0000-0000-0000-00000000000f', 'authenticated', 'authenticated', true);
set local role service_role;
select is(public.redeem_member_code((select r ->> 'code' from dc), 'b0000000-0000-0000-0000-00000000000b') ->> 'status', 'has_profile',
  'a device that already has a profile cannot take another');
select is(public.redeem_member_code((select r ->> 'code' from dc), 'f0000000-0000-0000-0000-00000000000f') ->> 'status', 'ok',
  'a new device links to Alice');
reset role;
select tests.login('f0000000-0000-0000-0000-00000000000f');
select results_eq($$ select name from public.groups $$, array['Group A'], 'the new device sees Alice''s groups');
select tests.logout();
set local role service_role;
select is(public.redeem_member_code((select r ->> 'code' from dc), 'e0000000-0000-0000-0000-00000000000e') ->> 'status', 'used',
  'a device code works once');
reset role;

-- Recovery codes: a second admin approves in groups of 9 or more ------------------------------------------
insert into public.profiles (id, display_name)
  select ('99000000-0000-0000-0000-' || lpad(i::text, 12, '0'))::uuid, 'Extra ' || i from generate_series(1, 6) i;
insert into public.memberships (group_id, profile_id)
  select 'aa000000-0000-0000-0000-0000000000aa', ('99000000-0000-0000-0000-' || lpad(i::text, 12, '0'))::uuid from generate_series(1, 6) i;
select tests.login('a0000000-0000-0000-0000-00000000000a');
create temp table rc on commit drop as
  select public.create_recovery_code('aa000000-0000-0000-0000-0000000000aa', '99000000-0000-0000-0000-000000000001') as r;
grant select on rc to authenticated, service_role;
select is((select (r ->> 'needs_approval')::boolean from rc), true, 'a group of 9 needs a second admin');
select tests.logout();
insert into auth.users (id, aud, role, is_anonymous) values ('70000000-0000-0000-0000-000000000007', 'authenticated', 'authenticated', true);
set local role service_role;
select is(public.redeem_member_code((select r ->> 'code' from rc), '70000000-0000-0000-0000-000000000007') ->> 'status', 'pending_approval',
  'an unapproved recovery code does not work');
reset role;
select tests.login('a0000000-0000-0000-0000-00000000000a');
select throws_ok(format('select public.approve_recovery_code(%L)', (select (r ->> 'id') from rc)),
  '42501', 'needs_second_admin', 'the issuer cannot approve their own code');
select tests.login('b0000000-0000-0000-0000-00000000000b');
select lives_ok(format('select public.approve_recovery_code(%L)', (select (r ->> 'id') from rc)), 'another admin approves');
select tests.logout();
set local role service_role;
select is(public.redeem_member_code((select r ->> 'code' from rc), '70000000-0000-0000-0000-000000000007') ->> 'status', 'ok',
  'the approved code reconnects the member');
reset role;

-- Owner leaves: the longest-serving admin takes over --------------------------------------------------
select tests.login('a0000000-0000-0000-0000-00000000000a');
select lives_ok($$ select public.leave_group('aa000000-0000-0000-0000-0000000000aa') $$, 'the owner leaves');
select tests.logout();
select is((select profile_id from public.memberships where group_id = 'aa000000-0000-0000-0000-0000000000aa' and role = 'owner' and status = 'active'),
  'b1000000-0000-0000-0000-00000000000b'::uuid, 'ownership passes to the admin');

select * from finish();
rollback;
