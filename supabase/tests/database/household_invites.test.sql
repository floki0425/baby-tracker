-- Invites and membership changes. Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email) values
  ('11111111-1111-4111-8111-111111111111', 'maya@example.com'),
  ('22222222-2222-4222-8222-222222222222', 'daniel@example.com'),
  ('33333333-3333-4333-8333-333333333333', 'rosa@example.com');

-- Maya's household with Ava and one log.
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
select is((select length(code) from t_invite), 6, 'the owner gets a 6-character code');
select is((select count(*)::int from public.invites where code_hash = public.invite_hash((select code from t_invite))), 1, 'only its hash is stored');
select ok((select (public.invite_preview((select code from t_invite)) ->> 'own')::boolean), 'the owner''s own invite says so');

-- Daniel previews and joins.
reset role;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
set local role authenticated;
select is(public.invite_preview((select code from t_invite)) ->> 'inviter', 'Maya', 'the invitee sees who invited them');
select is(
  public.accept_invite((select code from t_invite), 'bbbbbbbb-0000-4000-8000-000000000002', 'Daniel'),
  'aaaaaaaa-0000-4000-8000-000000000001'::uuid,
  'accepting joins the household'
);
select is((select count(*)::int from public.entries), 1, 'the new co-parent reads the household''s logs');

-- The code works once.
reset role;
select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);
set local role authenticated;
select throws_like(
  $$ select public.accept_invite((select code from t_invite), 'bbbbbbbb-0000-4000-8000-000000000003', 'Rosa') $$,
  'BT_INVITE_EXPIRED%', 'a used invite is refused'
);
select throws_like($$ select public.invite_preview('ZZZZZZ') $$, 'BT_INVITE_INVALID%', 'an unknown code is refused');

-- The household is full; Maya can't invite a third caregiver.
reset role;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
set local role authenticated;
select throws_like($$ select * from public.create_invite() $$, 'BT_HOUSEHOLD_FULL%', 'a third caregiver can''t be invited');

-- Maya removes Daniel: his log stays, and he reads nothing.
select public.remove_member('bbbbbbbb-0000-4000-8000-000000000002');
reset role;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.entries), 0, 'a removed caregiver reads nothing');
select is(public.my_household(), null, 'and has no household, so their phone clears it');

select * from finish();
rollback;
