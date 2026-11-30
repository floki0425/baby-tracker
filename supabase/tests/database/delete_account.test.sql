-- Account deletion. Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email) values
  ('11111111-1111-4111-8111-111111111111', 'maya@example.com'),
  ('22222222-2222-4222-8222-222222222222', 'daniel@example.com'),
  ('33333333-3333-4333-8333-333333333333', 'rosa@example.com');

-- Maya owns a household with Daniel as co-parent and one log; Rosa is alone in hers.
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
set local role authenticated;
select public.create_household('aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001', 'Maya');
insert into public.children (id, household_id, name, birth_date, colour, updated_at, updated_by) values
  ('cccccccc-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'Ava', '2026-11-01', 'feed', 1, 'bbbbbbbb-0000-4000-8000-000000000001');
insert into public.entries (id, household_id, child_id, type, started_at, ended_at, time_zone, details, created_by, updated_at, updated_by) values
  ('dddddddd-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'cccccccc-0000-4000-8000-000000000001',
   'diaper', 1, 1, 'UTC', '{"kind":"wet"}', 'bbbbbbbb-0000-4000-8000-000000000001', 1, 'bbbbbbbb-0000-4000-8000-000000000001');
create temp table t_invite as select * from public.create_invite();
grant select on t_invite to authenticated;

reset role;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
set local role authenticated;
select public.accept_invite((select code from t_invite), 'bbbbbbbb-0000-4000-8000-000000000002', 'Daniel');

reset role;
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);
set local role authenticated;
select public.create_household('aaaaaaaa-0000-4000-8000-000000000003', 'bbbbbbbb-0000-4000-8000-000000000003', 'Rosa');
insert into public.children (id, household_id, name, birth_date, colour, updated_at, updated_by) values
  ('cccccccc-0000-4000-8000-000000000003', 'aaaaaaaa-0000-4000-8000-000000000003', 'Leo', '2026-10-01', 'feed', 1, 'bbbbbbbb-0000-4000-8000-000000000003');

-- Only the Edge Function (service role) may call it.
select throws_ok($$ select public.delete_account_data('33333333-3333-4333-8333-333333333333') $$, '42501', null, 'a signed-in user can''t call it');

-- Maya deletes her account: the family keeps its log and Daniel becomes owner.
reset role;
set local role service_role;
select public.delete_account_data('11111111-1111-4111-8111-111111111111');
reset role;
select is((select owner_member_id from public.households where id = 'aaaaaaaa-0000-4000-8000-000000000001'),
  'bbbbbbbb-0000-4000-8000-000000000002'::uuid, 'ownership passes to the co-parent');
select is((select role from public.household_members where id = 'bbbbbbbb-0000-4000-8000-000000000002'), 'owner', 'who is now the owner');
select isnt((select deleted_at from public.household_members where id = 'bbbbbbbb-0000-4000-8000-000000000001'), null, 'Maya''s membership is removed');
select is((select count(*)::int from public.entries where household_id = 'aaaaaaaa-0000-4000-8000-000000000001'), 1, 'the family keeps her logs');
delete from auth.users where id = '11111111-1111-4111-8111-111111111111';
select is((select user_id from public.household_members where id = 'bbbbbbbb-0000-4000-8000-000000000001'), null, 'deleting the user unlinks the account');

-- Rosa, alone, deletes hers: everything of her household is gone.
set local role service_role;
select public.delete_account_data('33333333-3333-4333-8333-333333333333');
reset role;
select is((select count(*)::int from public.households where id = 'aaaaaaaa-0000-4000-8000-000000000003'), 0, 'her household is deleted');
select is((select count(*)::int from public.children where household_id = 'aaaaaaaa-0000-4000-8000-000000000003'), 0, 'with its children');
select is((select count(*)::int from public.household_members where household_id = 'aaaaaaaa-0000-4000-8000-000000000003'), 0, 'and its members');

select * from finish();
rollback;
