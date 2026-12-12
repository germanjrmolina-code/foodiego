create or replace function public.get_restaurant_staff(target_restaurant_id uuid)
returns table (
  membership_id uuid,
  user_id uuid,
  full_name text,
  email text,
  role public.restaurant_staff_role,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1
    from public.restaurant_staff current_membership
    where current_membership.restaurant_id = target_restaurant_id
      and current_membership.user_id = auth.uid()
      and current_membership.role in ('owner', 'manager')
  ) then
    raise exception 'Restaurant owner or manager access is required.'
      using errcode = '42501';
  end if;

  return query
  select
    membership.id,
    membership.user_id,
    profile.full_name,
    coalesce(auth_user.email::text, ''),
    membership.role,
    membership.created_at
  from public.restaurant_staff membership
  join public.profiles profile on profile.id = membership.user_id
  join auth.users auth_user on auth_user.id = membership.user_id
  where membership.restaurant_id = target_restaurant_id
  order by membership.created_at;
end;
$$;

create or replace function public.add_restaurant_staff_by_email(
  target_restaurant_id uuid,
  target_email text,
  target_role public.restaurant_staff_role
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_user_id uuid;
  new_membership_id uuid;
begin
  if auth.uid() is null or not exists (
    select 1
    from public.restaurant_staff current_membership
    where current_membership.restaurant_id = target_restaurant_id
      and current_membership.user_id = auth.uid()
      and current_membership.role = 'owner'
  ) then
    raise exception 'Restaurant owner access is required to add staff.'
      using errcode = '42501';
  end if;

  if target_role not in ('manager', 'staff') then
    raise exception 'New memberships must have the manager or staff role.'
      using errcode = '22023';
  end if;

  if target_email is null
    or length(btrim(target_email)) > 254
    or target_email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  then
    raise exception 'Enter a valid registered email address.'
      using errcode = '22023';
  end if;

  select auth_user.id
  into target_user_id
  from auth.users auth_user
  where lower(btrim(auth_user.email)) = lower(btrim(target_email))
  limit 1;

  if target_user_id is null then
    raise exception 'No registered account was found for that email address.'
      using errcode = 'P0002';
  end if;

  insert into public.restaurant_staff (restaurant_id, user_id, role)
  values (target_restaurant_id, target_user_id, target_role)
  returning id into new_membership_id;

  return new_membership_id;
exception
  when unique_violation then
    raise exception 'This account is already a member of the restaurant.'
      using errcode = '23505';
end;
$$;

revoke all on function public.get_restaurant_staff(uuid) from public, anon;
revoke all on function public.add_restaurant_staff_by_email(uuid, text, public.restaurant_staff_role)
  from public, anon;
grant execute on function public.get_restaurant_staff(uuid) to authenticated;
grant execute on function public.add_restaurant_staff_by_email(uuid, text, public.restaurant_staff_role)
  to authenticated;
