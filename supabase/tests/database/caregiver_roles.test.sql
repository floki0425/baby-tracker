-- Caregiver roles. Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

insert into auth.users (id, email) values
  ('11111111-1111-4111-8111-111111111111', 'maya@example.com'),
  ('22222222-2222-4222-8222-222222222222', 'rosa@example.com'),
  ('33333333-3333-4333-8333-333333333333', 'grandpa@example.com');

-- Maya's household with Ava and one log of hers.
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
set local role authenticated;
select public.create_household('aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001', 'Maya');
insert into public.children (id, household_id, name, birth_date, colour, updated_at, updated_by) values
  ('cccccccc-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'Ava', '2026-11-01', 'feed', 1, 'bbbbbbbb-0000-4000-8000-000000000001');
insert into public.entries (id, household_id, child_id, type, started_at, ended_at, time_zone, details, created_by, updated_at, updated_by) values
  ('dddddddd-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'cccccccc-0000-4000-8000-000000000001',
   'diaper', 1, 1, 'UTC', '{"kind":"wet"}', 'bbbbbbbb-0000-4000-8000-000000000001', 1, 'bbbbbbbb-0000-4000-8000-000000000001');
create temp table t_logger as select * from public.create_invite('logger');
grant select on t_logger to authenticated;
select throws_like($$ select * from public.create_invite('owner') $$, 'BT_BAD_ROLE%', 'an invite cannot make an owner');

-- Rosa joins as a logger.
reset role;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
set local role authenticated;
select is(public.invite_preview((select code from t_logger)) ->> 'role', 'logger', 'the invitee sees the role');
select public.accept_invite((select code from t_logger), 'bbbbbbbb-0000-4000-8000-000000000002', 'Rosa');
select is(public.my_role('aaaaaaaa-0000-4000-8000-000000000001'), 'logger', 'she joins with the invite''s role');
select lives_ok($$
  insert into public.entries (id, household_id, child_id, type, started_at, ended_at, time_zone, details, created_by, updated_at, updated_by) values
    ('dddddddd-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', 'cccccccc-0000-4000-8000-000000000001',
     'diaper', 2, 2, 'UTC', '{"kind":"dirty"}', 'bbbbbbbb-0000-4000-8000-000000000002', 2, 'bbbbbbbb-0000-4000-8000-000000000002')
$$, 'a logger logs');
update public.entries set note = 'mine', updated_at = 3 where id = 'dddddddd-0000-4000-8000-000000000002';
update public.entries set note = 'not mine', updated_at = 3 where id = 'dddddddd-0000-4000-8000-000000000001';
reset role;
select is((select note from public.entries where id = 'dddddddd-0000-4000-8000-000000000002'), 'mine', 'a logger edits her own log');
select is((select note from public.entries where id = 'dddddddd-0000-4000-8000-000000000001'), null, 'but not someone else''s');
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
set local role authenticated;
select throws_ok($$
  insert into public.children (id, household_id, name, birth_date, colour, updated_at, updated_by) values
    ('cccccccc-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', 'Ben', '2026-11-01', 'feed', 1, 'bbbbbbbb-0000-4000-8000-000000000002')
$$, '42501', null, 'a logger cannot add a child');

-- Maya makes Rosa view-only: now she writes nothing.
reset role;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
set local role authenticated;
select public.set_member_role('bbbbbbbb-0000-4000-8000-000000000002', 'viewer');
reset role;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
set local role authenticated;
select throws_ok($$
  insert into public.entries (id, household_id, child_id, type, started_at, ended_at, time_zone, details, created_by, updated_at, updated_by) values
    ('dddddddd-0000-4000-8000-000000000003', 'aaaaaaaa-0000-4000-8000-000000000001', 'cccccccc-0000-4000-8000-000000000001',
     'diaper', 4, 4, 'UTC', '{"kind":"wet"}', 'bbbbbbbb-0000-4000-8000-000000000002', 4, 'bbbbbbbb-0000-4000-8000-000000000002')
$$, '42501', null, 'a viewer cannot log');
select is((select count(*)::int from public.entries), 2, 'a viewer still reads every log');
select throws_like($$ select public.set_member_role('bbbbbbbb-0000-4000-8000-000000000001', 'viewer') $$, 'BT_NOT_OWNER%', 'only the owner changes roles');

select * from finish();
rollback;
