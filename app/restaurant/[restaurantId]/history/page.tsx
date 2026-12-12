import { connection } from "next/server";
import { Suspense } from "react";
import { ManagementLayout } from "@/components/management/management-sidebar";
import RestaurantHistory, {
  type RestaurantHistoryOrder,
} from "@/components/restaurant/restaurant-history";
import { requireRestaurantMembership } from "@/lib/management/authorization";

export default function RestaurantHistoryPage({
  params,
}: {
  params: Promise<{ restaurantId: string }>;
}) {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#fffaf3] p-8 text-stone-600">Loading restaurant history…</main>}>
      <RestaurantHistoryContent params={params} />
    </Suspense>
  );
}

async function RestaurantHistoryContent({
  params,
}: {
  params: Promise<{ restaurantId: string }>;
}) {
  await connection();
  const { restaurantId } = await params;
  const context = await requireRestaurantMembership(restaurantId, undefined, true);

  if (context.authorizationError || !context.membership) {
    return (
      <main className="min-h-screen bg-[#fffaf3] p-6">
        <section role="alert" className="mx-auto max-w-xl rounded-3xl border border-orange-100 bg-white p-8">
          <h1 className="text-2xl font-black">Restaurant access unavailable</h1>
          <p className="mt-3 text-sm text-stone-600">This account is not authorized to view that restaurant’s order history.</p>
        </section>
      </main>
    );
  }

  const [restaurant, result] = await Promise.all([
    context.supabase.from("restaurants").select("name").eq("id", restaurantId).maybeSingle(),
    context.supabase
      .from("restaurant_orders")
      .select("id, order_reference, created_at, fulfillment, payment_method, payment_received_at, customer_name, status, subtotal")
      .eq("restaurant_id", restaurantId)
      .order("created_at", { ascending: false })
      .limit(500),
  ]);
  if (restaurant.error) console.error("Unable to load restaurant history title.", restaurant.error);
  if (result.error) console.error("Unable to load restaurant order history.", result.error);

  const orders: RestaurantHistoryOrder[] = (result.data ?? []).map((order) => ({
    id: order.id,
    reference: order.order_reference,
    date: order.created_at,
    fulfillment: order.fulfillment,
    paymentMethod: order.payment_method,
    paymentReceivedAt: order.payment_received_at,
    customerName: order.customer_name,
    status: order.status,
    subtotal: order.subtotal,
  }));

  return (
    <ManagementLayout area="restaurant" active="Order history" restaurantId={restaurantId} restaurantRole={context.membership.role}>
      <header className="mb-6">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-orange-600">Restaurant operations</p>
        <h1 className="mt-2 text-3xl font-black">{restaurant.data?.name ?? "Order history"}</h1>
        <p className="mt-2 text-sm text-stone-600">Historical orders and their restaurant-specific statuses.</p>
      </header>
      {result.error ? (
        <div role="alert" className="rounded-2xl border border-red-200 bg-white p-6 text-red-800">Order history could not be loaded.</div>
      ) : (
        <RestaurantHistory orders={orders} />
      )}
    </ManagementLayout>
  );
}
