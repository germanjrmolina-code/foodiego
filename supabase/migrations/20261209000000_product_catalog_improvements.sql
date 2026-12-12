  alter table public.products
    alter column is_available set default false;

  create unique index if not exists products_restaurant_name_unique_idx
    on public.products (restaurant_id, lower(btrim(name)));

  drop policy if exists "Restaurant staff create products" on public.products;
  create policy "Restaurant staff and admins create products"
    on public.products for insert to authenticated
    with check (
      public.is_platform_admin()
      or public.has_restaurant_role(
        restaurant_id,
        array['owner', 'manager', 'staff']::public.restaurant_staff_role[]
      )
    );

  drop policy if exists "Restaurant staff update products" on public.products;
  create policy "Restaurant staff and admins update products"
    on public.products for update to authenticated
    using (
      public.is_platform_admin()
      or public.has_restaurant_role(
        restaurant_id,
        array['owner', 'manager', 'staff']::public.restaurant_staff_role[]
      )
    )
    with check (
      public.is_platform_admin()
      or public.has_restaurant_role(
        restaurant_id,
        array['owner', 'manager', 'staff']::public.restaurant_staff_role[]
      )
    );

  drop policy if exists "Managers delete products" on public.products;
  create policy "Managers and admins delete products"
    on public.products for delete to authenticated
    using (
      public.is_platform_admin()
      or public.has_restaurant_role(
        restaurant_id,
        array['owner', 'manager']::public.restaurant_staff_role[]
      )
    );
