-- Row-level security and sync rules (architecture step 4). Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

-- Two accounts: Maya owns a household; Stranger has none.
insert into auth.users (id, email) values
  ('11111111-1111-4111-8111-111111111111', 'maya@example.com'),
  ('22222222-2222-4222-8222-222222222222', 'stranger@example.com');

-- Maya uploads her phone's household.
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
set local role authenticated;
select lives_ok(
  $$ select public.create_household('aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001', 'Maya') $$,
  'a new account can create its household with the phone''s ids'
);
select lives_ok(
  $$ select public.create_household('aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001', 'Maya') $$,
  'creating the same household again is harmless'
);
select is(public.my_household(), 'aaaaaaaa-0000-4000-8000-000000000001'::uuid, 'my_household finds it');

insert into public.children (id, household_id, name, birth_date, colour, updated_at, updated_by) values
  ('cccccccc-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'Ava', '2026-11-01', 'feed', 1, 'bbbbbbbb-0000-4000-8000-000000000001');
insert into public.entries (id, household_id, child_id, type, started_at, ended_at, time_zone, details, created_by, updated_at, updated_by) values
  ('dddddddd-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'cccccccc-0000-4000-8000-000000000001',
   'diaper', 1, 1, 'Europe/London', '{"kind":"wet","colour":null,"consistency":null}', 'bbbbbbbb-0000-4000-8000-000000000001', 100, 'bbbbbbbb-0000-4000-8000-000000000001');
select is((select count(*) from public.entries)::int, 1, 'a member reads her household''s entries');

-- Last edit wins: an older edit pushed later is ignored.
insert into public.entries (id, household_id, child_id, type, started_at, ended_at, time_zone, details, created_by, updated_at, updated_by)
values ('dddddddd-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'cccccccc-0000-4000-8000-000000000001',
   'diaper', 1, 1, 'Europe/London', '{"kind":"dirty","colour":null,"consistency":null}', 'bbbbbbbb-0000-4000-8000-000000000001', 50, 'bbbbbbbb-0000-4000-8000-000000000001')
on conflict (id) do update set details = excluded.details, updated_at = excluded.updated_at, updated_by = excluded.updated_by;
select is((select details->>'kind' from public.entries), 'wet', 'an older edit does not overwrite a newer one');

select throws_ok(
  $$ update public.household_members set role = 'coparent' where id = 'bbbbbbbb-0000-4000-8000-000000000001' $$,
  'membership can only change through household functions',
  'a member cannot change a role with a plain update'
);

insert into public.children (id, household_id, name, birth_date, colour, updated_at, updated_by) values
  ('cccccccc-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', 'Ben', '2026-11-01', 'sleep', 1, 'bbbbbbbb-0000-4000-8000-000000000001');
select throws_like(
  $$ insert into public.children (id, household_id, name, birth_date, colour, updated_at, updated_by) values
     ('cccccccc-0000-4000-8000-000000000003', 'aaaaaaaa-0000-4000-8000-000000000001', 'Cal', '2026-11-01', 'pump', 1, 'bbbbbbbb-0000-4000-8000-000000000001') $$,
  'BT_CHILD_LIMIT%',
  'a third active child is refused'
);

-- A stranger sees and changes nothing.
reset role;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*) from public.entries)::int, 0, 'a stranger reads 0 entries');
select is((select count(*) from public.children)::int, 0, 'a stranger reads 0 children');
select throws_ok(
  $$ insert into public.entries (id, household_id, child_id, type, started_at, time_zone, details, created_by, updated_at, updated_by) values
     ('dddddddd-0000-4000-8000-000000000009', 'aaaaaaaa-0000-4000-8000-000000000001', 'cccccccc-0000-4000-8000-000000000001',
      'diaper', 1, 'UTC', '{}', 'bbbbbbbb-0000-4000-8000-000000000001', 1, 'bbbbbbbb-0000-4000-8000-000000000001') $$,
  '42501', null,
  'a stranger cannot add an entry to another household'
);
update public.entries set note = 'hacked';
reset role;
select is((select note from public.entries), null, 'a stranger''s update changes nothing');
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
set local role authenticated;
select throws_like(
  $$ select public.create_household('aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000009', 'X') $$,
  'BT_TAKEN%',
  'a stranger cannot claim an existing household id'
);

select * from finish();
rollback;
