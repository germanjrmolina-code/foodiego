import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import OrderDetails, { type DatabaseOrderDetails } from "./order-details";

export default function OrderDetailsPage({
  params,
}: {
  params: Promise<{ reference: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#fffaf3] px-5 py-10 text-[#29251f] sm:px-8 sm:py-14">
          <div className="mx-auto max-w-3xl rounded-3xl border border-orange-100 bg-white p-8 text-stone-600 shadow-sm">
            Loading order details…
          </div>
        </main>
      }
    >
      <OrderDetailsContent params={params} />
    </Suspense>
  );
}

async function OrderDetailsContent({
  params,
}: {
  params: Promise<{ reference: string }>;
}) {
  await connection();
  const { reference } = await params;

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) {
    console.error("Unable to verify the FoodieGo order-detail session.", userError);
  }
  if (userError || !user) {
    redirect("/login");
  }

  const { data: order, error: orderError } = await supabase
    .from("orders")
    .select(
      "id, reference, fulfillment, payment_method, delivery_street, delivery_city, delivery_postal_code, subtotal, delivery_fee, total, created_at, restaurant_orders(id, order_reference, restaurant_id, status, subtotal, payment_method, payment_received_at, restaurants(name), order_items(id, product_name, unit_price, quantity))"
    )
    .eq("customer_id", user.id)
    .eq("reference", reference)
    .maybeSingle();

  if (orderError) {
    console.error("Unable to load the requested FoodieGo order.", orderError);
  }

  const databaseOrder: DatabaseOrderDetails | null = order
    ? {
        reference: order.reference,
        createdAt: order.created_at,
        fulfillment: order.fulfillment,
        paymentMethod: order.payment_method,
        deliveryStreet: order.delivery_street,
        deliveryCity: order.delivery_city,
        deliveryPostalCode: order.delivery_postal_code,
        subtotal: order.subtotal,
        deliveryFee: order.delivery_fee,
        total: order.total,
        restaurantOrders: order.restaurant_orders.map((restaurantOrder) => ({
          id: restaurantOrder.id,
          reference: restaurantOrder.order_reference,
          restaurantName: restaurantOrder.restaurants?.name ?? null,
          status: restaurantOrder.status,
          subtotal: restaurantOrder.subtotal,
          paymentMethod: restaurantOrder.payment_method,
          paymentReceivedAt: restaurantOrder.payment_received_at,
          items: restaurantOrder.order_items.map((item) => ({
            id: item.id,
            name: item.product_name,
            unitPrice: item.unit_price,
            quantity: item.quantity,
          })),
        })),
      }
    : null;

  return (
    <OrderDetails
      key={reference}
      reference={reference}
      databaseOrder={databaseOrder}
      databaseError={Boolean(orderError)}
    />
  );
}
