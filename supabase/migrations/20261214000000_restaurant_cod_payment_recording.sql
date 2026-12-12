alter table public.restaurant_orders
  add column payment_received_at timestamptz,
  add column payment_received_by uuid references auth.users (id) on delete set null;

alter table public.restaurant_orders
  add constraint restaurant_orders_payment_receipt_requires_cod
  check (
    payment_received_at is null
    or coalesce((
      fulfillment = 'delivery'
      and payment_method = 'cash_on_delivery'
    ), false)
  );

create function public.record_restaurant_cod_payment(
  p_restaurant_id uuid,
  p_restaurant_order_id uuid
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fulfillment public.fulfillment_method;
  v_payment_method public.payment_method;
  v_status public.restaurant_order_status;
  v_payment_received_at timestamptz;
begin
  if auth.uid() is null or not public.has_restaurant_role(
    p_restaurant_id,
    array['owner', 'manager', 'staff']::public.restaurant_staff_role[]
  ) then
    raise exception 'Restaurant staff access is required to record COD payments.'
      using errcode = '42501';
  end if;

  select
    restaurant_order.fulfillment,
    restaurant_order.payment_method,
    restaurant_order.status,
    restaurant_order.payment_received_at
  into
    v_fulfillment,
    v_payment_method,
    v_status,
    v_payment_received_at
  from public.restaurant_orders restaurant_order
  where restaurant_order.id = p_restaurant_order_id
    and restaurant_order.restaurant_id = p_restaurant_id
  for update;

  if not found then
    raise exception 'The restaurant order could not be found.'
      using errcode = 'P0002';
  end if;

  if v_fulfillment is distinct from 'delivery'
    or v_payment_method is distinct from 'cash_on_delivery'
    or v_status is distinct from 'Completed'
  then
    raise exception 'Only completed Cash on Delivery orders can be marked as paid.'
      using errcode = '22023';
  end if;

  if v_payment_received_at is not null then
    raise exception 'This COD payment has already been recorded.'
      using errcode = '23505';
  end if;

  update public.restaurant_orders
  set
    payment_received_at = now(),
    payment_received_by = auth.uid()
  where id = p_restaurant_order_id
    and restaurant_id = p_restaurant_id
  returning payment_received_at into v_payment_received_at;

  return v_payment_received_at;
end;
$$;

revoke all on function public.record_restaurant_cod_payment(uuid, uuid)
  from public, anon;
grant execute on function public.record_restaurant_cod_payment(uuid, uuid)
  to authenticated;
