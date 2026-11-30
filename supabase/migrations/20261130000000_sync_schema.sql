-- BabyTrack shared schema (architecture step 2): the phone's tables, with stricter types.
-- One rule protects everything: you can only touch rows of a household you belong to.

create table public.households (
  id uuid primary key,
  owner_member_id uuid not null,
  updated_at bigint not null, updated_by uuid not null, deleted_at bigint,
  server_updated_at timestamptz not null default clock_timestamp()
);

create table public.household_members (
  id uuid primary key,
  household_id uuid not null references public.households (id),
  user_id uuid references auth.users (id) on delete set null,
  display_name text not null check (char_length(display_name) between 1 and 100),
  role text not null check (role in ('owner', 'coparent')),
  updated_at bigint not null, updated_by uuid not null, deleted_at bigint,
  server_updated_at timestamptz not null default clock_timestamp()
);

create table public.children (
  id uuid primary key,
  household_id uuid not null references public.households (id),
  name text not null check (char_length(name) between 1 and 50),
  birth_date date not null, due_date date,
  feeding_type text check (feeding_type in ('breast', 'bottle', 'both', 'unsure')),
  colour text not null, archived_at bigint,
  updated_at bigint not null, updated_by uuid not null, deleted_at bigint,
  server_updated_at timestamptz not null default clock_timestamp()
);

create table public.entries (
  id uuid primary key,
  household_id uuid not null references public.households (id),
  child_id uuid not null references public.children (id),
  type text not null check (type in ('breastfeed', 'bottle', 'pump', 'diaper', 'sleep', 'growth', 'vaccination', 'milestone')),
  started_at bigint not null, ended_at bigint,
  time_zone text not null,
  details jsonb not null check (jsonb_typeof(details) = 'object'),
  note text check (char_length(note) <= 500),
  created_by uuid not null,
  updated_at bigint not null, updated_by uuid not null, deleted_at bigint,
  server_updated_at timestamptz not null default clock_timestamp()
);

create table public.stash_items (
  id uuid primary key,
  household_id uuid not null references public.households (id),
  volume_ml integer not null check (volume_ml >= 0),
  pumped_at bigint not null,
  location text not null check (location in ('fridge', 'freezer')),
  status text not null check (status in ('stored', 'used', 'discarded')),
  source_entry_id uuid, -- no foreign key: the stash item can reach the server before its pump entry
  updated_at bigint not null, updated_by uuid not null, deleted_at bigint,
  server_updated_at timestamptz not null default clock_timestamp()
);

-- The pull reads "this household, newer than my cursor".
create index households_pull on public.households (server_updated_at);
create index household_members_pull on public.household_members (household_id, server_updated_at);
create index household_members_user on public.household_members (user_id) where deleted_at is null;
create index children_pull on public.children (household_id, server_updated_at);
create index entries_pull on public.entries (household_id, server_updated_at);
create index stash_items_pull on public.stash_items (household_id, server_updated_at);

-- Membership checks, as security definer so policies can call them without recursing into RLS.
create function public.is_member(h uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.household_members m
    where m.household_id = h and m.user_id = (select auth.uid()) and m.deleted_at is null
  );
$$;

create function public.is_owner(h uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.household_members m
    where m.household_id = h and m.user_id = (select auth.uid()) and m.deleted_at is null and m.role = 'owner'
  );
$$;

-- Last edit wins (decision A2): keep whichever row has the later phone time, ties broken by
-- member id in byte order (as the phone compares strings). A losing push still gets a new stamp,
-- so the phone that sent it pulls the winner back.
create function public.keep_newest() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (
    new.updated_at < old.updated_at
    or (new.updated_at = old.updated_at and new.updated_by::text collate "C" < old.updated_by::text collate "C")
  ) then
    old.server_updated_at := clock_timestamp();
    return old;
  end if;
  new.server_updated_at := clock_timestamp();
  return new;
end;
$$;

-- A row never moves to another household.
create function public.keep_household() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.household_id <> old.household_id then
    raise exception 'household_id cannot change';
  end if;
  return new;
end;
$$;

-- Roles, links to accounts and ownership change only through database functions, never a plain update.
create function public.protect_membership() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and (new.role <> old.role or new.user_id is distinct from old.user_id) then
    raise exception 'membership can only change through household functions';
  end if;
  return new;
end;
$$;

create function public.protect_owner() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and new.owner_member_id <> old.owner_member_id then
    raise exception 'ownership can only change through household functions';
  end if;
  return new;
end;
$$;

-- Free limit, enforced on the server too (decision D6): at most 2 active children in R1.
create function public.limit_children() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.deleted_at is null and new.archived_at is null and (
    select count(*) from public.children c
    where c.household_id = new.household_id and c.id <> new.id and c.deleted_at is null and c.archived_at is null
  ) >= 2 then
    raise exception 'BT_CHILD_LIMIT: a household can have 2 active children';
  end if;
  return new;
end;
$$;

-- Triggers fire in name order: the checks (a_) run before the stamp (z_).
create trigger z_keep_newest before insert or update on public.households for each row execute function public.keep_newest();
create trigger z_keep_newest before insert or update on public.household_members for each row execute function public.keep_newest();
create trigger z_keep_newest before insert or update on public.children for each row execute function public.keep_newest();
create trigger z_keep_newest before insert or update on public.entries for each row execute function public.keep_newest();
create trigger z_keep_newest before insert or update on public.stash_items for each row execute function public.keep_newest();
create trigger a_keep_household before update on public.household_members for each row execute function public.keep_household();
create trigger a_keep_household before update on public.children for each row execute function public.keep_household();
create trigger a_keep_household before update on public.entries for each row execute function public.keep_household();
create trigger a_keep_household before update on public.stash_items for each row execute function public.keep_household();
create trigger a_protect_membership before update on public.household_members for each row execute function public.protect_membership();
create trigger a_protect_owner before update on public.households for each row execute function public.protect_owner();
create trigger a_limit_children before insert or update on public.children for each row execute function public.limit_children();

-- Row-level security. No delete policies anywhere: the app soft-deletes (decision D3).
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.children enable row level security;
alter table public.entries enable row level security;
alter table public.stash_items enable row level security;

create policy "members read" on public.households for select to authenticated using (public.is_member(id));
create policy "owner changes" on public.households for update to authenticated using (public.is_owner(id)) with check (public.is_owner(id));

create policy "members read" on public.household_members for select to authenticated using (public.is_member(household_id));
create policy "self changes" on public.household_members for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "members read" on public.children for select to authenticated using (public.is_member(household_id));
create policy "members add" on public.children for insert to authenticated with check (public.is_member(household_id));
create policy "members change" on public.children for update to authenticated
  using (public.is_member(household_id)) with check (public.is_member(household_id));

create policy "members read" on public.stash_items for select to authenticated using (public.is_member(household_id));
create policy "members add" on public.stash_items for insert to authenticated with check (public.is_member(household_id));
create policy "members change" on public.stash_items for update to authenticated
  using (public.is_member(household_id)) with check (public.is_member(household_id));

-- An entry's child must be in the same household, so a log can't be attached to another family's child.
create policy "members read" on public.entries for select to authenticated using (public.is_member(household_id));
create policy "members add" on public.entries for insert to authenticated with check (
  public.is_member(household_id)
  and exists (select 1 from public.children c where c.id = child_id and c.household_id = entries.household_id)
);
create policy "members change" on public.entries for update to authenticated
  using (public.is_member(household_id))
  with check (
    public.is_member(household_id)
    and exists (select 1 from public.children c where c.id = child_id and c.household_id = entries.household_id)
  );

-- First upload (architecture, household flows): the phone's own IDs become the household, and the
-- member is linked to this account. Saved with updated_at 0, so the phone's full rows, pushed
-- next, win. Safe to call again for the same household.
create function public.create_household(p_household uuid, p_member uuid, p_display_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not signed in';
  end if;
  if exists (select 1 from public.household_members where user_id = uid and deleted_at is null) then
    if exists (select 1 from public.household_members where user_id = uid and household_id = p_household and deleted_at is null) then
      return;
    end if;
    raise exception 'BT_HAS_HOUSEHOLD: this account already belongs to a household';
  end if;
  if exists (select 1 from public.households where id = p_household) then
    raise exception 'BT_TAKEN: that household id is in use';
  end if;
  insert into public.households (id, owner_member_id, updated_at, updated_by) values (p_household, p_member, 0, p_member);
  insert into public.household_members (id, household_id, user_id, display_name, role, updated_at, updated_by)
  values (p_member, p_household, uid, left(coalesce(nullif(trim(p_display_name), ''), 'Me'), 100), 'owner', 0, p_member);
end;
$$;

-- The household this account belongs to, if any: tells a phone whether to upload or restore.
create function public.my_household() returns uuid
language sql stable security definer set search_path = '' as $$
  select household_id from public.household_members
  where user_id = (select auth.uid()) and deleted_at is null
  limit 1;
$$;

revoke execute on function public.create_household(uuid, uuid, text), public.my_household(), public.is_member(uuid), public.is_owner(uuid) from public, anon;
grant execute on function public.create_household(uuid, uuid, text), public.my_household(), public.is_member(uuid), public.is_owner(uuid) to authenticated;

-- Realtime only nudges the other phone to pull; RLS is checked on these events.
alter publication supabase_realtime add table public.household_members, public.children, public.entries, public.stash_items;

-- shortcut: rows soft-deleted over 30 days ago are not purged yet (decision D3); add a pg_cron job before launch.
