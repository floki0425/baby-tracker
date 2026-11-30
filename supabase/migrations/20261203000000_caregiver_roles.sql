-- Caregiver roles and more than 2 caregivers (PRD R2, UX step 4): the role column gains logger
-- and viewer, invites carry the role to join with, and write policies check the role.
--   owner, coparent (full): log, edit any entry, add and edit children, use the stash
--   logger: log, edit and delete only their own entries, use the stash; children are read-only
--   viewer: reads everything, writes nothing (except their own display name)

alter table public.household_members drop constraint household_members_role_check;
alter table public.household_members add constraint household_members_role_check
  check (role in ('owner', 'coparent', 'logger', 'viewer'));

alter table public.invites add column role text not null default 'coparent'
  check (role in ('coparent', 'logger', 'viewer'));

-- The caller's role in household h, or null when not a member.
create function public.my_role(h uuid) returns text
language sql stable security definer set search_path = '' as $$
  select m.role from public.household_members m
  where m.household_id = h and m.user_id = (select auth.uid()) and m.deleted_at is null
  limit 1;
$$;

create function public.can_log(h uuid) returns boolean
language sql stable set search_path = '' as $$
  select coalesce(public.my_role(h) in ('owner', 'coparent', 'logger'), false);
$$;

create function public.has_full_access(h uuid) returns boolean
language sql stable set search_path = '' as $$
  select coalesce(public.my_role(h) in ('owner', 'coparent'), false);
$$;

-- shortcut: no caregiver limit for any household until item 21 records plans; then this returns
-- true at 2 caregivers unless the household has the Family Bundle entitlement.
create function public.household_full(h uuid) returns boolean
language sql stable set search_path = '' as $$
  select false;
$$;

-- Children: full access only.
drop policy "members add" on public.children;
drop policy "members change" on public.children;
create policy "full access adds" on public.children for insert to authenticated with check (public.has_full_access(household_id));
create policy "full access changes" on public.children for update to authenticated
  using (public.has_full_access(household_id)) with check (public.has_full_access(household_id));

-- Stash: anyone who logs (a bottle from the stash changes it).
drop policy "members add" on public.stash_items;
drop policy "members change" on public.stash_items;
create policy "loggers add" on public.stash_items for insert to authenticated with check (public.can_log(household_id));
create policy "loggers change" on public.stash_items for update to authenticated
  using (public.can_log(household_id)) with check (public.can_log(household_id));

-- Entries: loggers add, and change only what they created; full access changes any. The insert
-- check also covers full access on any row, because sync's upsert runs it before the update.
drop policy "members add" on public.entries;
drop policy "members change" on public.entries;
create policy "loggers add" on public.entries for insert to authenticated with check (
  (public.has_full_access(household_id) or (public.can_log(household_id) and created_by = (public.my_membership()).id))
  and exists (select 1 from public.children c where c.id = child_id and c.household_id = entries.household_id)
);
create policy "loggers change own, full access any" on public.entries for update to authenticated
  using (public.has_full_access(household_id) or (public.can_log(household_id) and created_by = (public.my_membership()).id))
  with check (
    (public.has_full_access(household_id) or (public.can_log(household_id) and created_by = (public.my_membership()).id))
    and exists (select 1 from public.children c where c.id = child_id and c.household_id = entries.household_id)
  );

-- Owner only: the role to join with. Replaces create_invite(), which had no role.
drop function public.create_invite();
create function public.create_invite(p_role text default 'coparent') returns table (id uuid, code text, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  me public.household_members := public.my_membership();
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; -- no 0/O or 1/I/L, easy to read aloud
  new_code text := '';
  i int;
begin
  if me.id is null or me.role <> 'owner' then
    raise exception 'BT_NOT_OWNER: only the owner can invite';
  end if;
  if p_role not in ('coparent', 'logger', 'viewer') then
    raise exception 'BT_BAD_ROLE: unknown role';
  end if;
  if public.household_full(me.household_id) then
    raise exception 'BT_HOUSEHOLD_FULL: this household has no caregiver slots left';
  end if;
  update public.invites set revoked_at = now()
  where household_id = me.household_id and used_at is null and revoked_at is null;
  for i in 1..6 loop
    new_code := new_code || substr(alphabet, 1 + (get_byte(extensions.gen_random_bytes(1), 0) % length(alphabet)), 1);
  end loop;
  return query
    insert into public.invites (household_id, code_hash, created_by, role)
    values (me.household_id, public.invite_hash(new_code), me.id, p_role)
    returning invites.id, new_code, invites.expires_at;
end;
$$;

create or replace function public.invite_preview(code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  inv public.invites := public.usable_invite(code);
  me public.household_members := public.my_membership();
begin
  return jsonb_build_object(
    'household_id', inv.household_id,
    'owner_member_id', (select owner_member_id from public.households where id = inv.household_id),
    'inviter', (select display_name from public.household_members where id = inv.created_by),
    'own', me.household_id is not distinct from inv.household_id,
    'full', public.household_full(inv.household_id),
    'role', inv.role,
    'children', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'birth_date', c.birth_date) order by c.birth_date, c.name)
      from public.children c
      where c.household_id = inv.household_id and c.deleted_at is null and c.archived_at is null
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.accept_invite(code text, p_member uuid, p_display_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  inv public.invites;
  me public.household_members := public.my_membership();
begin
  if uid is null then
    raise exception 'not signed in';
  end if;
  select * into inv from public.invites where code_hash = public.invite_hash(code) for update;
  perform public.usable_invite(code);
  if me.household_id = inv.household_id then
    raise exception 'BT_OWN_INVITE: you are already in this household';
  end if;
  if me.id is not null then
    if public.active_members(me.household_id) > 1 then
      raise exception 'BT_HAS_HOUSEHOLD: leave your current household first';
    end if;
    update public.household_members set deleted_at = public.now_ms(), updated_at = public.now_ms() where id = me.id;
    update public.households set deleted_at = public.now_ms(), updated_at = public.now_ms() where id = me.household_id;
  end if;
  if public.household_full(inv.household_id) then
    raise exception 'BT_HOUSEHOLD_FULL: this household has no caregiver slots left';
  end if;
  insert into public.household_members (id, household_id, user_id, display_name, role, updated_at, updated_by)
  values (p_member, inv.household_id, uid, left(coalesce(nullif(trim(p_display_name), ''), 'Caregiver'), 100), inv.role, public.now_ms(), p_member);
  update public.invites set used_at = now(), used_by = p_member where id = inv.id;
  return inv.household_id;
end;
$$;

-- Owner only: change another caregiver's role. Ownership moves only through transfer_ownership.
create function public.set_member_role(p_member uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.household_members := public.my_membership();
begin
  if me.id is null or me.role <> 'owner' or p_member = me.id then
    raise exception 'BT_NOT_OWNER: only the owner can change roles';
  end if;
  if p_role not in ('coparent', 'logger', 'viewer') then
    raise exception 'BT_BAD_ROLE: unknown role';
  end if;
  update public.household_members set role = p_role, updated_at = public.now_ms(), updated_by = me.id
  where id = p_member and household_id = me.household_id and deleted_at is null;
end;
$$;

revoke execute on function public.create_invite(text), public.set_member_role(uuid, text), public.my_role(uuid),
  public.can_log(uuid), public.has_full_access(uuid), public.household_full(uuid) from public, anon;
grant execute on function public.create_invite(text), public.set_member_role(uuid, text), public.my_role(uuid),
  public.can_log(uuid), public.has_full_access(uuid), public.household_full(uuid) to authenticated;
