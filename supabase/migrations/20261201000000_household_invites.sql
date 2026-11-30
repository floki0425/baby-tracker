-- Household invites and membership changes (architecture, household flows). Every change runs
-- through one database function, so it fully happens or not at all and RLS needs no loophole.

create extension if not exists pgcrypto with schema extensions;

-- Server only: codes are stored hashed, like passwords. The owner can read pending invites
-- (expiry, revoke); nobody reads or writes codes directly.
create table public.invites (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id),
  code_hash text not null unique,
  created_by uuid not null, -- member id
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_at timestamptz, used_by uuid,
  revoked_at timestamptz
);
alter table public.invites enable row level security;
create policy "owner reads" on public.invites for select to authenticated using (public.is_owner(household_id));
revoke insert, update, delete on public.invites from anon, authenticated;

create function public.invite_hash(code text) returns text
language sql immutable set search_path = '' as $$
  select encode(extensions.digest(upper(trim(code)), 'sha256'), 'hex');
$$;

create function public.now_ms() returns bigint
language sql stable set search_path = '' as $$
  select (extract(epoch from clock_timestamp()) * 1000)::bigint;
$$;

create function public.active_members(h uuid) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.household_members where household_id = h and deleted_at is null;
$$;

-- The caller's active membership, if any.
create function public.my_membership() returns public.household_members
language sql stable security definer set search_path = '' as $$
  select * from public.household_members where user_id = (select auth.uid()) and deleted_at is null limit 1;
$$;

-- Owner only: a 6-character code valid for 7 days. One pending invite at a time; a new one revokes the old.
create function public.create_invite() returns table (id uuid, code text, expires_at timestamptz)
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
  if public.active_members(me.household_id) >= 2 then
    raise exception 'BT_HOUSEHOLD_FULL: a household can have 2 caregivers';
  end if;
  update public.invites set revoked_at = now()
  where household_id = me.household_id and used_at is null and revoked_at is null;
  for i in 1..6 loop
    new_code := new_code || substr(alphabet, 1 + (get_byte(extensions.gen_random_bytes(1), 0) % length(alphabet)), 1);
  end loop;
  return query
    insert into public.invites (household_id, code_hash, created_by)
    values (me.household_id, public.invite_hash(new_code), me.id)
    returning invites.id, new_code, invites.expires_at;
end;
$$;

create function public.revoke_invite(p_invite uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.invites set revoked_at = now()
  where id = p_invite and used_at is null and revoked_at is null and public.is_owner(household_id);
end;
$$;

-- A usable invite for this code, or a clear error the app can word.
create function public.usable_invite(code text) returns public.invites
language plpgsql stable security definer set search_path = '' as $$
declare
  inv public.invites;
begin
  select * into inv from public.invites where code_hash = public.invite_hash(code);
  if inv.id is null then
    raise exception 'BT_INVITE_INVALID: no invite has this code';
  end if;
  if inv.used_at is not null or inv.revoked_at is not null or inv.expires_at < now() then
    raise exception 'BT_INVITE_EXPIRED: this invite has expired or was already used';
  end if;
  return inv;
end;
$$;

-- What the Join screen shows before joining: "Maya invited you to Ava's family", and the
-- household's children, so a parent with their own logs can choose what to merge.
create function public.invite_preview(code text) returns jsonb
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
    'full', public.active_members(inv.household_id) >= 2,
    'children', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'birth_date', c.birth_date) order by c.birth_date, c.name)
      from public.children c
      where c.household_id = inv.household_id and c.deleted_at is null and c.archived_at is null
    ), '[]'::jsonb)
  );
end;
$$;

-- Joins with the phone's own new member id. A caller alone in their own household (they set up
-- and backed up before being invited) leaves it here; the phone moves their logs across (O3).
create function public.accept_invite(code text, p_member uuid, p_display_name text) returns uuid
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
  if public.active_members(inv.household_id) >= 2 then
    raise exception 'BT_HOUSEHOLD_FULL: a household can have 2 caregivers';
  end if;
  insert into public.household_members (id, household_id, user_id, display_name, role, updated_at, updated_by)
  values (p_member, inv.household_id, uid, left(coalesce(nullif(trim(p_display_name), ''), 'Co-parent'), 100), 'coparent', public.now_ms(), p_member);
  update public.invites set used_at = now(), used_by = p_member where id = inv.id;
  return inv.household_id;
end;
$$;

-- Co-parent leaves; the owner must transfer ownership first (decision T5). Their logs stay.
create function public.leave_household() returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.household_members := public.my_membership();
begin
  if me.id is null then
    return;
  end if;
  if me.role = 'owner' and public.active_members(me.household_id) > 1 then
    raise exception 'BT_OWNER_MUST_TRANSFER: transfer ownership before leaving';
  end if;
  update public.household_members set deleted_at = public.now_ms(), updated_at = public.now_ms(), updated_by = me.id where id = me.id;
end;
$$;

-- Owner removes the co-parent: their entries stay, attributed to them (CG-2); their phone loses
-- access at once and clears the household on its next sync.
create function public.remove_member(p_member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.household_members := public.my_membership();
begin
  if me.id is null or me.role <> 'owner' or p_member = me.id then
    raise exception 'BT_NOT_OWNER: only the owner can remove a caregiver';
  end if;
  update public.household_members set deleted_at = public.now_ms(), updated_at = public.now_ms(), updated_by = me.id
  where id = p_member and household_id = me.household_id and deleted_at is null;
end;
$$;

-- Swaps roles in one step (decision T5).
create function public.transfer_ownership(p_member uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me public.household_members := public.my_membership();
begin
  if me.id is null or me.role <> 'owner' then
    raise exception 'BT_NOT_OWNER: only the owner can transfer ownership';
  end if;
  if not exists (select 1 from public.household_members where id = p_member and household_id = me.household_id and deleted_at is null and id <> me.id) then
    raise exception 'BT_NOT_MEMBER: that caregiver is not in this household';
  end if;
  update public.household_members set role = 'coparent', updated_at = public.now_ms(), updated_by = me.id where id = me.id;
  update public.household_members set role = 'owner', updated_at = public.now_ms(), updated_by = me.id where id = p_member;
  update public.households set owner_member_id = p_member, updated_at = public.now_ms(), updated_by = me.id where id = me.household_id;
end;
$$;

revoke execute on function
  public.create_invite(), public.revoke_invite(uuid), public.invite_preview(text), public.accept_invite(text, uuid, text),
  public.leave_household(), public.remove_member(uuid), public.transfer_ownership(uuid),
  public.usable_invite(text), public.my_membership(), public.active_members(uuid)
from public, anon;
grant execute on function
  public.create_invite(), public.revoke_invite(uuid), public.invite_preview(text), public.accept_invite(text, uuid, text),
  public.leave_household(), public.remove_member(uuid), public.transfer_ownership(uuid)
to authenticated;
