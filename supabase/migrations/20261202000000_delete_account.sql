-- Account deletion (PRD AC-16, architecture "Deleting the account"). The delete-account Edge
-- Function calls this with the admin key, then deletes the auth user; nobody else can call it.
-- For every household the user was ever in: when no one else is active there, all its data is
-- deleted for good; otherwise the family keeps its logs, the co-parent becomes owner if needed,
-- and the user's membership is marked removed. Deleting the auth user then unlinks the account.

create function public.delete_account_data(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  h uuid;
  heir uuid;
begin
  for h in select distinct household_id from public.household_members where user_id = p_user loop
    select id into heir from public.household_members
    where household_id = h and deleted_at is null and user_id is distinct from p_user
    order by role = 'owner' desc, updated_at
    limit 1;

    if heir is null then
      delete from public.invites where household_id = h;
      delete from public.entries where household_id = h;
      delete from public.stash_items where household_id = h;
      delete from public.children where household_id = h;
      delete from public.household_members where household_id = h;
      delete from public.households where id = h;
    else
      if (select owner_member_id from public.households where id = h) in (select id from public.household_members where user_id = p_user) then
        update public.household_members set role = 'owner', updated_at = public.now_ms(), updated_by = heir where id = heir;
        update public.households set owner_member_id = heir, updated_at = public.now_ms(), updated_by = heir where id = h;
      end if;
      update public.household_members
      set role = 'coparent', deleted_at = coalesce(deleted_at, public.now_ms()), updated_at = public.now_ms(), updated_by = heir
      where household_id = h and user_id = p_user;
    end if;
  end loop;
end;
$$;

revoke execute on function public.delete_account_data(uuid) from public, anon, authenticated;
grant execute on function public.delete_account_data(uuid) to service_role;
