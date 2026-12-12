revoke update on table public.restaurants from public, anon, authenticated;
grant update (name, slug, city) on table public.restaurants to authenticated;

revoke insert, update, delete on table public.restaurant_staff
  from public, anon, authenticated;
drop policy if exists "Owners manage restaurant staff" on public.restaurant_staff;
drop policy if exists "Owners update restaurant staff" on public.restaurant_staff;
drop policy if exists "Owners remove restaurant staff" on public.restaurant_staff;

revoke insert, update on table public.products from public, anon, authenticated;
grant update (is_available) on table public.products to authenticated;

create or replace function public.set_restaurant_active(
  p_restaurant_id uuid,
  p_is_active boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.is_platform_admin() then
    raise exception 'Platform administrator access is required.'
      using errcode = '42501';
  end if;

  update public.restaurants
  set is_active = p_is_active
  where id = p_restaurant_id;

  if not found then
    raise exception 'The restaurant could not be found.'
      using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.create_restaurant_product(
  p_restaurant_id uuid,
  p_category_id uuid,
  p_name text,
  p_description text,
  p_price numeric,
  p_image_path text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product_id uuid;
begin
  if p_restaurant_id is null or p_category_id is null then
    raise exception 'Choose a valid restaurant and product category.'
      using errcode = '22023';
  end if;

  if auth.uid() is null or not public.has_restaurant_role(
    p_restaurant_id,
    array['owner', 'manager', 'staff']::public.restaurant_staff_role[]
  ) then
    raise exception 'Restaurant membership is required to create products.'
      using errcode = '42501';
  end if;

  if p_name is null or length(btrim(p_name)) not between 1 and 200
    or p_description is null or length(p_description) > 2000
    or p_price is null or p_price < 0 or p_price > 1000000
  then
    raise exception 'Enter a valid product name, description, and price.'
      using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.categories category
    where category.id = p_category_id
      and category.restaurant_id = p_restaurant_id
  ) then
    raise exception 'Choose a category belonging to this restaurant.'
      using errcode = '23503';
  end if;

  if p_image_path is not null and (
    left(p_image_path, length(p_restaurant_id::text) + 1)
      <> (p_restaurant_id::text || '/')
    or not public.can_manage_restaurant_media(p_restaurant_id::text)
  ) then
    raise exception 'Only restaurant owners and managers may attach product images.'
      using errcode = '42501';
  end if;

  insert into public.products (
    restaurant_id,
    category_id,
    name,
    description,
    price,
    image_path,
    is_available
  )
  values (
    p_restaurant_id,
    p_category_id,
    btrim(p_name),
    p_description,
    p_price,
    p_image_path,
    false
  )
  returning id into v_product_id;

  return v_product_id;
end;
$$;

create or replace function public.update_restaurant_product_details(
  p_product_id uuid,
  p_restaurant_id uuid,
  p_category_id uuid,
  p_name text,
  p_description text,
  p_price numeric,
  p_image_path text,
  p_replace_image boolean
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_previous_image_path text;
begin
  if p_product_id is null or p_restaurant_id is null or p_category_id is null then
    raise exception 'Choose a valid product, restaurant, and category.'
      using errcode = '22023';
  end if;

  if auth.uid() is null or not public.has_restaurant_role(
    p_restaurant_id,
    array['owner', 'manager']::public.restaurant_staff_role[]
  ) then
    raise exception 'Restaurant owner or manager access is required.'
      using errcode = '42501';
  end if;

  if p_name is null or length(btrim(p_name)) not between 1 and 200
    or p_description is null or length(p_description) > 2000
    or p_price is null or p_price < 0 or p_price > 1000000
  then
    raise exception 'Enter a valid product name, description, and price.'
      using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.categories category
    where category.id = p_category_id
      and category.restaurant_id = p_restaurant_id
  ) then
    raise exception 'Choose a category belonging to this restaurant.'
      using errcode = '23503';
  end if;

  if p_replace_image is null then
    raise exception 'The image replacement option is invalid.'
      using errcode = '22023';
  end if;
  if p_replace_image and (
    p_image_path is null
    or left(p_image_path, length(p_restaurant_id::text) + 1)
      <> (p_restaurant_id::text || '/')
    or not public.can_manage_restaurant_media(p_restaurant_id::text)
  ) then
    raise exception 'Only restaurant owners and managers may replace product images.'
      using errcode = '42501';
  end if;
  if not p_replace_image and p_image_path is not null then
    raise exception 'An image path was provided without requesting an image replacement.'
      using errcode = '22023';
  end if;

  select product.image_path
  into v_previous_image_path
  from public.products product
  where product.id = p_product_id
    and product.restaurant_id = p_restaurant_id
  for update;

  if not found then
    raise exception 'The product could not be found.'
      using errcode = 'P0002';
  end if;

  update public.products product
  set category_id = p_category_id,
      name = btrim(p_name),
      description = p_description,
      price = p_price,
      image_path = case
        when p_replace_image then p_image_path
        else product.image_path
      end
  where product.id = p_product_id
    and product.restaurant_id = p_restaurant_id;

  return v_previous_image_path;
end;
$$;

create or replace function public.replace_restaurant_product_image(
  p_product_id uuid,
  p_restaurant_id uuid,
  p_image_path text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_previous_image_path text;
begin
  if p_product_id is null or p_restaurant_id is null then
    raise exception 'Choose a valid product and restaurant.'
      using errcode = '22023';
  end if;

  if auth.uid() is null or not public.has_restaurant_role(
    p_restaurant_id,
    array['owner', 'manager']::public.restaurant_staff_role[]
  ) then
    raise exception 'Restaurant owner or manager access is required.'
      using errcode = '42501';
  end if;

  if p_image_path is null
    or left(p_image_path, length(p_restaurant_id::text) + 1)
      <> (p_restaurant_id::text || '/')
    or not public.can_manage_restaurant_media(p_restaurant_id::text)
  then
    raise exception 'Only restaurant owners and managers may replace product images.'
      using errcode = '42501';
  end if;

  select product.image_path
  into v_previous_image_path
  from public.products product
  where product.id = p_product_id
    and product.restaurant_id = p_restaurant_id
  for update;

  if not found then
    raise exception 'The product could not be found.'
      using errcode = 'P0002';
  end if;

  update public.products product
  set image_path = p_image_path
  where product.id = p_product_id
    and product.restaurant_id = p_restaurant_id;

  return v_previous_image_path;
end;
$$;

create or replace function public.add_restaurant_staff_admin(
  p_restaurant_id uuid,
  p_user_id uuid,
  p_role public.restaurant_staff_role
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membership_id uuid;
begin
  if auth.uid() is null or not public.is_platform_admin() then
    raise exception 'Platform administrator access is required.'
      using errcode = '42501';
  end if;

  if p_role is null then
    raise exception 'Choose a valid restaurant staff role.'
      using errcode = '22023';
  end if;

  insert into public.restaurant_staff (restaurant_id, user_id, role)
  values (p_restaurant_id, p_user_id, p_role)
  returning id into v_membership_id;

  return v_membership_id;
end;
$$;

create or replace function public.update_restaurant_staff_role_admin(
  p_membership_id uuid,
  p_role public.restaurant_staff_role
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membership_id uuid;
begin
  if auth.uid() is null or not public.is_platform_admin() then
    raise exception 'Platform administrator access is required.'
      using errcode = '42501';
  end if;

  if p_role is null then
    raise exception 'Choose a valid restaurant staff role.'
      using errcode = '22023';
  end if;

  update public.restaurant_staff
  set role = p_role
  where id = p_membership_id
  returning id into v_membership_id;

  if not found then
    raise exception 'The staff membership could not be found.'
      using errcode = 'P0002';
  end if;

  return v_membership_id;
end;
$$;

create or replace function public.remove_restaurant_staff_admin(
  p_membership_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membership_id uuid;
begin
  if auth.uid() is null or not public.is_platform_admin() then
    raise exception 'Platform administrator access is required.'
      using errcode = '42501';
  end if;

  delete from public.restaurant_staff
  where id = p_membership_id
  returning id into v_membership_id;

  if not found then
    raise exception 'The staff membership could not be found.'
      using errcode = 'P0002';
  end if;

  return v_membership_id;
end;
$$;

create or replace function public.update_restaurant_staff_role(
  target_restaurant_id uuid,
  target_membership_id uuid,
  target_role public.restaurant_staff_role
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membership_id uuid;
begin
  if auth.uid() is null or not exists (
    select 1
    from public.restaurant_staff current_membership
    where current_membership.restaurant_id = target_restaurant_id
      and current_membership.user_id = auth.uid()
      and current_membership.role = 'owner'
  ) then
    raise exception 'Restaurant owner access is required.'
      using errcode = '42501';
  end if;

  if target_role is null or target_role not in ('manager', 'staff') then
    raise exception 'Only manager and staff roles may be assigned.'
      using errcode = '22023';
  end if;

  update public.restaurant_staff
  set role = target_role
  where id = target_membership_id
    and restaurant_id = target_restaurant_id
    and user_id <> auth.uid()
    and role <> 'owner'
  returning id into v_membership_id;

  if not found then
    raise exception 'The staff membership could not be found or cannot be changed.'
      using errcode = 'P0002';
  end if;

  return v_membership_id;
end;
$$;

create or replace function public.remove_restaurant_staff_member(
  target_restaurant_id uuid,
  target_membership_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membership_id uuid;
begin
  if auth.uid() is null or not exists (
    select 1
    from public.restaurant_staff current_membership
    where current_membership.restaurant_id = target_restaurant_id
      and current_membership.user_id = auth.uid()
      and current_membership.role = 'owner'
  ) then
    raise exception 'Restaurant owner access is required.'
      using errcode = '42501';
  end if;

  delete from public.restaurant_staff
  where id = target_membership_id
    and restaurant_id = target_restaurant_id
    and user_id <> auth.uid()
    and role <> 'owner'
  returning id into v_membership_id;

  if not found then
    raise exception 'The staff membership could not be found or cannot be removed.'
      using errcode = 'P0002';
  end if;

  return v_membership_id;
end;
$$;

revoke all on function public.set_restaurant_active(uuid, boolean) from public, anon;
revoke all on function public.create_restaurant_product(uuid, uuid, text, text, numeric, text) from public, anon;
revoke all on function public.update_restaurant_product_details(uuid, uuid, uuid, text, text, numeric, text, boolean) from public, anon;
revoke all on function public.replace_restaurant_product_image(uuid, uuid, text) from public, anon;
revoke all on function public.add_restaurant_staff_admin(uuid, uuid, public.restaurant_staff_role) from public, anon;
revoke all on function public.update_restaurant_staff_role_admin(uuid, public.restaurant_staff_role) from public, anon;
revoke all on function public.remove_restaurant_staff_admin(uuid) from public, anon;
revoke all on function public.update_restaurant_staff_role(uuid, uuid, public.restaurant_staff_role) from public, anon;
revoke all on function public.remove_restaurant_staff_member(uuid, uuid) from public, anon;

grant execute on function public.set_restaurant_active(uuid, boolean) to authenticated;
grant execute on function public.create_restaurant_product(uuid, uuid, text, text, numeric, text) to authenticated;
grant execute on function public.update_restaurant_product_details(uuid, uuid, uuid, text, text, numeric, text, boolean) to authenticated;
grant execute on function public.replace_restaurant_product_image(uuid, uuid, text) to authenticated;
grant execute on function public.add_restaurant_staff_admin(uuid, uuid, public.restaurant_staff_role) to authenticated;
grant execute on function public.update_restaurant_staff_role_admin(uuid, public.restaurant_staff_role) to authenticated;
grant execute on function public.remove_restaurant_staff_admin(uuid) to authenticated;
grant execute on function public.update_restaurant_staff_role(uuid, uuid, public.restaurant_staff_role) to authenticated;
grant execute on function public.remove_restaurant_staff_member(uuid, uuid) to authenticated;
