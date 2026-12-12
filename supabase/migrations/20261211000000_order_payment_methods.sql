create type public.payment_method as enum (
  'cash_on_delivery',
  'cash_on_pickup'
);

alter table public.orders
  add column payment_method public.payment_method;

alter table public.restaurant_orders
  add column payment_method public.payment_method;

alter table public.orders
  add constraint orders_payment_method_matches_fulfillment
  check (
    payment_method is null
    or (fulfillment = 'delivery' and payment_method = 'cash_on_delivery')
    or (fulfillment = 'pickup' and payment_method = 'cash_on_pickup')
  );

alter table public.restaurant_orders
  add constraint restaurant_orders_payment_method_matches_fulfillment
  check (
    payment_method is null
    or (fulfillment = 'delivery' and payment_method = 'cash_on_delivery')
    or (fulfillment = 'pickup' and payment_method = 'cash_on_pickup')
  );

create function public.place_order_with_payment(
  p_idempotency_key uuid,
  p_fulfillment public.fulfillment_method,
  p_payment_method public.payment_method,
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
begin
  if v_customer_id is null then
    raise exception 'Sign in is required to place an order.'
      using errcode = '28000';
  end if;

  if p_payment_method is null
    or (p_fulfillment = 'delivery' and p_payment_method <> 'cash_on_delivery')
    or (p_fulfillment = 'pickup' and p_payment_method <> 'cash_on_pickup')
  then
    raise exception 'Choose the cash payment method that matches your fulfillment method.'
      using errcode = '22023';
  end if;

  v_order_id := public.place_order(
    p_idempotency_key,
    p_fulfillment,
    p_customer,
    p_delivery_address,
    p_items
  );

  update public.orders
  set payment_method = p_payment_method
  where id = v_order_id
    and customer_id = v_customer_id;

  if not found then
    raise exception 'The order could not be associated with this customer.'
      using errcode = '42501';
  end if;

  update public.restaurant_orders
  set payment_method = p_payment_method
  where order_id = v_order_id;

  if not found then
    raise exception 'The restaurant orders could not be updated with the payment method.'
      using errcode = 'P0002';
  end if;

  return v_order_id;
end;
$$;

revoke all on function public.place_order(uuid, public.fulfillment_method, jsonb, jsonb, jsonb)
  from public, anon, authenticated;
revoke all on function public.place_order_with_payment(
  uuid,
  public.fulfillment_method,
  public.payment_method,
  jsonb,
  jsonb,
  jsonb
) from public, anon;
grant execute on function public.place_order_with_payment(
  uuid,
  public.fulfillment_method,
  public.payment_method,
  jsonb,
  jsonb,
  jsonb
) to authenticated;
