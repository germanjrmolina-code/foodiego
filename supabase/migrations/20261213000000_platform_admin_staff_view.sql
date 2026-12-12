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
  if auth.uid() is null or not (
    public.is_platform_admin()
    or exists (
      select 1
      from public.restaurant_staff current_membership
      where current_membership.restaurant_id = target_restaurant_id
        and current_membership.user_id = auth.uid()
        and current_membership.role in ('owner', 'manager')
    )
  ) then
    raise exception 'Platform administrator or restaurant owner/manager access is required.'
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

revoke all on function public.get_restaurant_staff(uuid) from public, anon;
grant execute on function public.get_restaurant_staff(uuid) to authenticated;
