create type public.platform_role as enum ('customer', 'platform_admin');
create type public.restaurant_staff_role as enum ('owner', 'manager', 'staff');
create type public.fulfillment_method as enum ('delivery', 'pickup');
create type public.restaurant_order_status as enum (
  'Pending',
  'Confirmed',
  'Preparing',
  'Ready for Pickup',
  'Out for Delivery',
  'Completed',
  'Cancelled'
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  phone text,
  role public.platform_role not null default 'customer',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.restaurants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text not null default '',
  address_line text not null default '',
  city text not null default '',
  postal_code text not null default '',
  phone text not null default '',
  email text not null default '',
  logo_path text,
  cover_image_path text,
  operating_hours jsonb not null default '{}'::jsonb,
  is_active boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.restaurant_staff (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.restaurant_staff_role not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (restaurant_id, user_id),
  unique (id, restaurant_id)
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  name text not null,
  slug text not null,
  display_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (restaurant_id, slug),
  unique (id, restaurant_id)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  category_id uuid not null,
  name text not null,
  description text not null default '',
  price numeric(10, 2) not null check (price >= 0),
  image_path text,
  is_available boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, restaurant_id),
  foreign key (category_id, restaurant_id)
    references public.categories (id, restaurant_id)
    on delete restrict
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  idempotency_key uuid not null,
  customer_id uuid not null references public.profiles (id) on delete restrict,
  customer_name text not null,
  customer_phone text not null,
  customer_email text not null,
  fulfillment public.fulfillment_method not null,
  delivery_street text,
  delivery_city text,
  delivery_postal_code text,
  subtotal numeric(12, 2) not null check (subtotal >= 0),
  delivery_fee numeric(12, 2) not null check (delivery_fee >= 0),
  total numeric(12, 2) not null check (total = subtotal + delivery_fee),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (customer_id, idempotency_key),
  check (
    (fulfillment = 'delivery'
      and nullif(trim(delivery_street), '') is not null
      and nullif(trim(delivery_city), '') is not null
      and nullif(trim(delivery_postal_code), '') is not null)
    or
    (fulfillment = 'pickup'
      and delivery_street is null
      and delivery_city is null
      and delivery_postal_code is null)
  )
);

create table public.restaurant_orders (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  restaurant_id uuid not null references public.restaurants (id) on delete restrict,
  order_reference text not null,
  customer_name text not null,
  customer_phone text not null,
  customer_email text not null,
  fulfillment public.fulfillment_method not null,
  delivery_street text,
  delivery_city text,
  delivery_postal_code text,
  status public.restaurant_order_status not null default 'Pending',
  subtotal numeric(12, 2) not null check (subtotal >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (order_id, restaurant_id),
  unique (id, restaurant_id)
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_order_id uuid not null,
  restaurant_id uuid not null,
  product_id uuid,
  product_name text not null,
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  quantity integer not null check (quantity between 1 and 99),
  created_at timestamptz not null default now(),
  foreign key (restaurant_order_id, restaurant_id)
    references public.restaurant_orders (id, restaurant_id)
    on delete cascade,
  foreign key (product_id, restaurant_id)
    references public.products (id, restaurant_id)
    on delete set null (product_id)
);

create index restaurant_staff_user_id_idx on public.restaurant_staff (user_id);
create index categories_restaurant_active_idx on public.categories (restaurant_id, is_active, display_order);
create index products_restaurant_available_idx on public.products (restaurant_id, is_available);
create index products_category_id_idx on public.products (category_id);
create index orders_customer_created_idx on public.orders (customer_id, created_at desc);
create index restaurant_orders_restaurant_status_idx on public.restaurant_orders (restaurant_id, status, created_at desc);
create index restaurant_orders_order_id_idx on public.restaurant_orders (order_id);
create index order_items_restaurant_order_idx on public.order_items (restaurant_order_id);
create index order_items_product_id_idx on public.order_items (product_id);

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger auth_user_profile_created
  after insert on auth.users
  for each row execute function public.create_profile_for_new_user();

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger restaurants_updated_at before update on public.restaurants
  for each row execute function public.set_updated_at();
create trigger restaurant_staff_updated_at before update on public.restaurant_staff
  for each row execute function public.set_updated_at();
create trigger categories_updated_at before update on public.categories
  for each row execute function public.set_updated_at();
create trigger products_updated_at before update on public.products
  for each row execute function public.set_updated_at();
create trigger orders_updated_at before update on public.orders
  for each row execute function public.set_updated_at();
create trigger restaurant_orders_updated_at before update on public.restaurant_orders
  for each row execute function public.set_updated_at();

create function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'platform_admin'
  );
$$;

create function public.has_restaurant_role(
  target_restaurant_id uuid,
  allowed_roles public.restaurant_staff_role[] default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_platform_admin() or exists (
    select 1
    from public.restaurant_staff s
    where s.restaurant_id = target_restaurant_id
      and s.user_id = (select auth.uid())
      and (allowed_roles is null or s.role = any (allowed_roles))
  );
$$;

create function public.can_access_order(target_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_platform_admin() or exists (
    select 1
    from public.orders o
    where o.id = target_order_id
      and o.customer_id = (select auth.uid())
  );
$$;

create function public.can_access_restaurant_order(target_restaurant_order_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_platform_admin() or exists (
    select 1
    from public.restaurant_orders ro
    join public.orders o on o.id = ro.order_id
    where ro.id = target_restaurant_order_id
      and (
        o.customer_id = (select auth.uid())
        or exists (
          select 1
          from public.restaurant_staff s
          where s.restaurant_id = ro.restaurant_id
            and s.user_id = (select auth.uid())
        )
      )
  );
$$;

create function public.can_access_customer_profile(target_customer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select target_customer_id = (select auth.uid())
    or public.is_platform_admin()
    or exists (
      select 1
      from public.orders o
      join public.restaurant_orders ro on ro.order_id = o.id
      join public.restaurant_staff s on s.restaurant_id = ro.restaurant_id
      where o.customer_id = target_customer_id
        and s.user_id = (select auth.uid())
    );
$$;

create function public.can_manage_restaurant_media(restaurant_folder text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_platform_admin() or exists (
    select 1
    from public.restaurant_staff s
    where s.restaurant_id::text = restaurant_folder
      and s.user_id = (select auth.uid())
      and s.role in ('owner', 'manager')
  );
$$;

create function public.place_order(
  p_idempotency_key uuid,
  p_fulfillment public.fulfillment_method,
  p_customer jsonb,
  p_delivery_address jsonb,
  p_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_customer_id uuid := auth.uid();
  v_order_id uuid;
  v_reference text;
  v_customer_name text;
  v_customer_phone text;
  v_customer_email text;
  v_street text;
  v_city text;
  v_postal_code text;
  v_line_count integer;
  v_distinct_product_count integer;
  v_valid_product_count integer;
  v_subtotal numeric(12, 2);
  v_delivery_fee numeric(12, 2);
begin
  if v_customer_id is null then
    raise exception 'Sign in is required to place a database order.'
      using errcode = '28000';
  end if;

  if p_idempotency_key is null then
    raise exception 'An idempotency key is required.'
      using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_customer_id::text || ':' || p_idempotency_key::text, 0)
  );

  select o.id into v_order_id
  from public.orders o
  where o.customer_id = v_customer_id
    and o.idempotency_key = p_idempotency_key;
  if v_order_id is not null then
    return v_order_id;
  end if;

  if p_fulfillment is null then
    raise exception 'Choose delivery or pickup.'
      using errcode = '22023';
  end if;

  if jsonb_typeof(p_customer) is distinct from 'object' then
    raise exception 'Customer contact information is required.'
      using errcode = '22023';
  end if;

  v_customer_name := nullif(trim(p_customer ->> 'full_name'), '');
  v_customer_phone := nullif(trim(p_customer ->> 'phone'), '');
  v_customer_email := nullif(trim(p_customer ->> 'email'), '');
  if v_customer_name is null or length(v_customer_name) > 160
     or v_customer_phone is null or length(v_customer_phone) > 32
     or v_customer_phone !~ '^[+0-9][0-9 ()-]{6,31}$'
     or v_customer_email is null or length(v_customer_email) > 254
     or v_customer_email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Valid customer name, phone, and email are required.'
      using errcode = '22023';
  end if;

  if p_fulfillment = 'delivery' then
    if jsonb_typeof(p_delivery_address) is distinct from 'object' then
      raise exception 'A delivery address is required.'
        using errcode = '22023';
    end if;
    v_street := nullif(trim(p_delivery_address ->> 'street'), '');
    v_city := nullif(trim(p_delivery_address ->> 'city'), '');
    v_postal_code := nullif(trim(p_delivery_address ->> 'postal_code'), '');
    if v_street is null or v_city is null or v_postal_code is null
       or length(v_street) > 240 or length(v_city) > 120 or length(v_postal_code) > 24 then
      raise exception 'A complete delivery address is required.'
        using errcode = '22023';
    end if;
  elsif p_delivery_address is not null then
    raise exception 'Pickup orders must not include a delivery address.'
      using errcode = '22023';
  end if;

  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'An order must contain a product list.'
      using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 50 then
    raise exception 'An order must contain between 1 and 50 product lines.'
      using errcode = '22023';
  end if;

  select count(*), count(distinct requested.product_id)
  into v_line_count, v_distinct_product_count
  from jsonb_to_recordset(p_items) as requested(product_id uuid, quantity integer);
  if v_line_count < 1 or v_line_count <> v_distinct_product_count then
    raise exception 'Order product lines must be valid and unique.'
      using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_items) as requested(product_id uuid, quantity integer)
    where requested.product_id is null
      or requested.quantity is null
      or requested.quantity < 1
      or requested.quantity > 99
  ) then
    raise exception 'Product quantities must be between 1 and 99.'
      using errcode = '22023';
  end if;

  perform p.id
  from public.products p
  join public.restaurants r on r.id = p.restaurant_id
  join jsonb_to_recordset(p_items) as requested(product_id uuid, quantity integer)
    on requested.product_id = p.id
  where p.is_available and r.is_active
  for share of p, r;

  select count(*)
  into v_valid_product_count
  from jsonb_to_recordset(p_items) as requested(product_id uuid, quantity integer)
  join public.products p on p.id = requested.product_id and p.is_available
  join public.restaurants r on r.id = p.restaurant_id and r.is_active;
  if v_valid_product_count <> v_line_count then
    raise exception 'One or more products are unavailable. Refresh the menu and try again.'
      using errcode = '22023';
  end if;

  select coalesce(sum(p.price * requested.quantity), 0)::numeric(12, 2)
  into v_subtotal
  from jsonb_to_recordset(p_items) as requested(product_id uuid, quantity integer)
  join public.products p on p.id = requested.product_id and p.is_available
  join public.restaurants r on r.id = p.restaurant_id and r.is_active;

  v_delivery_fee := case when p_fulfillment = 'delivery' then 49.00 else 0.00 end;
  v_order_id := gen_random_uuid();
  v_reference := 'FG-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));

  insert into public.orders (
    id, reference, idempotency_key, customer_id,
    customer_name, customer_phone, customer_email, fulfillment,
    delivery_street, delivery_city, delivery_postal_code,
    subtotal, delivery_fee, total
  ) values (
    v_order_id, v_reference, p_idempotency_key, v_customer_id,
    v_customer_name, v_customer_phone, v_customer_email, p_fulfillment,
    v_street, v_city, v_postal_code,
    v_subtotal, v_delivery_fee, v_subtotal + v_delivery_fee
  );

  insert into public.restaurant_orders (
    order_id, restaurant_id, order_reference,
    customer_name, customer_phone, customer_email, fulfillment,
    delivery_street, delivery_city, delivery_postal_code, subtotal
  )
  select
    v_order_id,
    p.restaurant_id,
    v_reference,
    v_customer_name,
    v_customer_phone,
    v_customer_email,
    p_fulfillment,
    v_street,
    v_city,
    v_postal_code,
    sum(p.price * requested.quantity)::numeric(12, 2)
  from jsonb_to_recordset(p_items) as requested(product_id uuid, quantity integer)
  join public.products p on p.id = requested.product_id
  group by p.restaurant_id;

  insert into public.order_items (
    restaurant_order_id, restaurant_id, product_id, product_name, unit_price, quantity
  )
  select ro.id, p.restaurant_id, p.id, p.name, p.price, requested.quantity
  from jsonb_to_recordset(p_items) as requested(product_id uuid, quantity integer)
  join public.products p on p.id = requested.product_id
  join public.restaurant_orders ro
    on ro.order_id = v_order_id and ro.restaurant_id = p.restaurant_id;

  return v_order_id;
end;
$$;

create function public.update_restaurant_order_status(
  p_restaurant_order_id uuid,
  p_next_status public.restaurant_order_status
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current_status public.restaurant_order_status;
  v_fulfillment public.fulfillment_method;
  v_order_id uuid;
  v_restaurant_id uuid;
  v_is_allowed boolean := false;
begin
  select ro.status, o.fulfillment, ro.order_id, ro.restaurant_id
  into v_current_status, v_fulfillment, v_order_id, v_restaurant_id
  from public.restaurant_orders ro
  join public.orders o on o.id = ro.order_id
  where ro.id = p_restaurant_order_id
  for update of ro;

  if v_current_status is null then
    raise exception 'Restaurant order not found.' using errcode = 'P0002';
  end if;

  if not public.has_restaurant_role(
    v_restaurant_id,
    array['owner', 'manager', 'staff']::public.restaurant_staff_role[]
  ) then
    raise exception 'You are not authorized to update this restaurant order.'
      using errcode = '42501';
  end if;

  v_is_allowed :=
    (v_current_status = 'Pending' and p_next_status in ('Confirmed', 'Cancelled'))
    or (v_current_status = 'Confirmed' and p_next_status in ('Preparing', 'Cancelled'))
    or (v_current_status = 'Preparing' and p_next_status = 'Cancelled')
    or (
      v_current_status = 'Preparing'
      and v_fulfillment = 'pickup'
      and p_next_status = 'Ready for Pickup'
    )
    or (
      v_current_status = 'Preparing'
      and v_fulfillment = 'delivery'
      and p_next_status = 'Out for Delivery'
    )
    or (
      v_current_status = 'Ready for Pickup'
      and v_fulfillment = 'pickup'
      and p_next_status in ('Completed', 'Cancelled')
    )
    or (
      v_current_status = 'Out for Delivery'
      and v_fulfillment = 'delivery'
      and p_next_status in ('Completed', 'Cancelled')
    );

  if not coalesce(v_is_allowed, false) then
    raise exception 'That order status transition is not allowed.'
      using errcode = '22023';
  end if;

  update public.restaurant_orders
  set status = p_next_status
  where id = p_restaurant_order_id;
end;
$$;

revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.create_profile_for_new_user() from public, anon, authenticated;
revoke all on function public.is_platform_admin() from public, anon, authenticated;
revoke all on function public.has_restaurant_role(uuid, public.restaurant_staff_role[]) from public, anon, authenticated;
revoke all on function public.can_access_order(uuid) from public, anon, authenticated;
revoke all on function public.can_access_restaurant_order(uuid) from public, anon, authenticated;
revoke all on function public.can_access_customer_profile(uuid) from public, anon, authenticated;
revoke all on function public.can_manage_restaurant_media(text) from public, anon, authenticated;
revoke all on function public.place_order(uuid, public.fulfillment_method, jsonb, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.update_restaurant_order_status(uuid, public.restaurant_order_status) from public, anon, authenticated;

grant execute on function public.is_platform_admin() to authenticated;
grant execute on function public.has_restaurant_role(uuid, public.restaurant_staff_role[]) to anon, authenticated;
grant execute on function public.can_access_order(uuid) to authenticated;
grant execute on function public.can_access_restaurant_order(uuid) to authenticated;
grant execute on function public.can_access_customer_profile(uuid) to authenticated;
grant execute on function public.can_manage_restaurant_media(text) to authenticated;
grant execute on function public.place_order(uuid, public.fulfillment_method, jsonb, jsonb, jsonb) to authenticated;
grant execute on function public.update_restaurant_order_status(uuid, public.restaurant_order_status) to authenticated;

alter table public.profiles enable row level security;
alter table public.restaurants enable row level security;
alter table public.restaurant_staff enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.restaurant_orders enable row level security;
alter table public.order_items enable row level security;

revoke all on public.profiles, public.restaurants, public.restaurant_staff,
  public.categories, public.products, public.orders,
  public.restaurant_orders, public.order_items from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;
grant select on public.restaurants, public.categories, public.products to anon, authenticated;
grant insert, update, delete on public.restaurants, public.restaurant_staff,
  public.categories, public.products to authenticated;
grant select on public.restaurant_staff, public.orders,
  public.restaurant_orders, public.order_items to authenticated;

create policy "Profiles readable by their owner and authorized order participants"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.can_access_customer_profile(id));
create policy "Customers update their own editable profile fields"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "Active restaurants are publicly readable"
  on public.restaurants for select to anon, authenticated
  using (is_active or public.has_restaurant_role(id, null));
create policy "Platform admins create restaurants"
  on public.restaurants for insert to authenticated
  with check (public.is_platform_admin());
create policy "Restaurant managers update restaurant details"
  on public.restaurants for update to authenticated
  using (public.has_restaurant_role(id, array['owner', 'manager']::public.restaurant_staff_role[]))
  with check (public.has_restaurant_role(id, array['owner', 'manager']::public.restaurant_staff_role[]));
create policy "Platform admins delete restaurants"
  on public.restaurants for delete to authenticated
  using (public.is_platform_admin());

create policy "Staff can read their restaurant membership"
  on public.restaurant_staff for select to authenticated
  using (user_id = (select auth.uid()) or public.has_restaurant_role(restaurant_id, array['owner', 'manager']::public.restaurant_staff_role[]));
create policy "Owners manage restaurant staff"
  on public.restaurant_staff for insert to authenticated
  with check (public.has_restaurant_role(restaurant_id, array['owner']::public.restaurant_staff_role[]));
create policy "Owners update restaurant staff"
  on public.restaurant_staff for update to authenticated
  using (public.has_restaurant_role(restaurant_id, array['owner']::public.restaurant_staff_role[]))
  with check (public.has_restaurant_role(restaurant_id, array['owner']::public.restaurant_staff_role[]));
create policy "Owners remove restaurant staff"
  on public.restaurant_staff for delete to authenticated
  using (public.has_restaurant_role(restaurant_id, array['owner']::public.restaurant_staff_role[]));

create policy "Active categories are publicly readable"
  on public.categories for select to anon, authenticated
  using (
    (is_active and exists (
      select 1 from public.restaurants r
      where r.id = restaurant_id and r.is_active
    ))
    or public.has_restaurant_role(restaurant_id, null)
  );
create policy "Managers create restaurant categories"
  on public.categories for insert to authenticated
  with check (public.has_restaurant_role(restaurant_id, array['owner', 'manager']::public.restaurant_staff_role[]));
create policy "Managers update restaurant categories"
  on public.categories for update to authenticated
  using (public.has_restaurant_role(restaurant_id, array['owner', 'manager']::public.restaurant_staff_role[]))
  with check (public.has_restaurant_role(restaurant_id, array['owner', 'manager']::public.restaurant_staff_role[]));
create policy "Managers delete restaurant categories"
  on public.categories for delete to authenticated
  using (public.has_restaurant_role(restaurant_id, array['owner', 'manager']::public.restaurant_staff_role[]));

create policy "Available products are publicly readable"
  on public.products for select to anon, authenticated
  using (
    (is_available and exists (
      select 1 from public.restaurants r
      where r.id = restaurant_id and r.is_active
    ))
    or public.has_restaurant_role(restaurant_id, null)
  );
create policy "Restaurant staff create products"
  on public.products for insert to authenticated
  with check (public.has_restaurant_role(restaurant_id, array['owner', 'manager', 'staff']::public.restaurant_staff_role[]));
create policy "Restaurant staff update products"
  on public.products for update to authenticated
  using (public.has_restaurant_role(restaurant_id, array['owner', 'manager', 'staff']::public.restaurant_staff_role[]))
  with check (public.has_restaurant_role(restaurant_id, array['owner', 'manager', 'staff']::public.restaurant_staff_role[]));
create policy "Managers delete products"
  on public.products for delete to authenticated
  using (public.has_restaurant_role(restaurant_id, array['owner', 'manager']::public.restaurant_staff_role[]));

create policy "Customers and platform admins read checkout orders"
  on public.orders for select to authenticated
  using (customer_id = (select auth.uid()) or public.is_platform_admin());
create policy "Customers and restaurant staff read restaurant sub-orders"
  on public.restaurant_orders for select to authenticated
  using (public.can_access_restaurant_order(id));
create policy "Customers and restaurant staff read order items"
  on public.order_items for select to authenticated
  using (public.can_access_restaurant_order(restaurant_order_id));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('restaurant-media', 'restaurant-media', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/avif']),
  ('product-images', 'product-images', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do nothing;

create policy "Restaurant media may be listed by authorized staff"
  on storage.objects for select to authenticated
  using (
    bucket_id in ('restaurant-media', 'product-images')
    and public.can_manage_restaurant_media((storage.foldername(name))[1])
  );
create policy "Restaurant managers upload restaurant media"
  on storage.objects for insert to authenticated
  with check (
    bucket_id in ('restaurant-media', 'product-images')
    and public.can_manage_restaurant_media((storage.foldername(name))[1])
  );
create policy "Restaurant managers update restaurant media"
  on storage.objects for update to authenticated
  using (
    bucket_id in ('restaurant-media', 'product-images')
    and public.can_manage_restaurant_media((storage.foldername(name))[1])
  )
  with check (
    bucket_id in ('restaurant-media', 'product-images')
    and public.can_manage_restaurant_media((storage.foldername(name))[1])
  );
create policy "Restaurant managers delete restaurant media"
  on storage.objects for delete to authenticated
  using (
    bucket_id in ('restaurant-media', 'product-images')
    and public.can_manage_restaurant_media((storage.foldername(name))[1])
  );

comment on table public.orders is
  'One customer checkout. restaurant_orders contains restaurant-specific sub-orders.';
comment on table public.restaurant_orders is
  'One sub-order per restaurant within a customer checkout; status is managed per restaurant.';
comment on table public.order_items is
  'Price/name snapshots preserve checkout history. Product deletion nulls product_id but keeps the snapshot.';
