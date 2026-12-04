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
-- Weeks, picks, ratings and discussion history are added to this seed in Phase 3 and 4.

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
