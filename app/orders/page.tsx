import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import AuthControls from "@/components/auth/auth-controls";
import { createClient } from "@/lib/supabase/server";
import LegacyOrders from "./legacy-orders";

const currency = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
});

function formatOrderDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : date.toLocaleString("en-PH", { timeZone: "Asia/Manila" });
}

export default function OrdersPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#fffaf3] px-5 py-10 text-[#29251f] sm:px-8 sm:py-14 lg:px-12">
          <div className="mx-auto max-w-4xl rounded-3xl border border-orange-100 bg-white p-8 text-stone-600 shadow-sm">
            Loading your order history…
          </div>
        </main>
      }
    >
      <OrdersContent />
    </Suspense>
  );
}

async function OrdersContent() {
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) {
    console.error("Unable to verify the FoodieGo order-history session.", userError);
  }
  if (userError || !user) {
    redirect("/login");
  }

  const { data: orders, error: ordersError } = await supabase
    .from("orders")
    .select(
      "id, reference, fulfillment, payment_method, total, created_at, restaurant_orders(id, order_reference, status, payment_method, payment_received_at, restaurants(name))"
    )
    .eq("customer_id", user.id)
    .order("created_at", { ascending: false });

  if (ordersError) {
    console.error("Unable to load the signed-in customer's FoodieGo orders.", ordersError);
  }

  return (
    <main className="min-h-screen bg-[#fffaf3] px-5 py-10 text-[#29251f] sm:px-8 sm:py-14 lg:px-12">
      <div className="mx-auto max-w-4xl">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <Link href="/" className="text-2xl font-black tracking-tight">
            Foodie<span className="text-orange-500">Go.</span>
          </Link>
          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="/#menu"
              className="text-sm font-bold text-stone-600 transition hover:text-orange-600"
            >
              Back to menu
            </Link>
            <AuthControls />
          </div>
        </header>

        <div className="mb-8 mt-10">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-orange-600">
            Your FoodieGo activity
          </p>
          <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">
            Order history
          </h1>
          <p className="mt-2 text-sm leading-6 text-stone-600 sm:text-base">
            Database orders are shown first. Older browser-only order summaries,
            if any, are kept in a separate section below.
          </p>
        </div>

        <section aria-labelledby="database-orders-heading">
          <h2 id="database-orders-heading" className="sr-only">
            FoodieGo database orders
          </h2>
          {ordersError ? (
            <div
              role="alert"
              className="rounded-3xl border border-red-200 bg-white p-6 shadow-sm sm:p-8"
            >
              <h3 className="text-lg font-extrabold">
                Database order history unavailable
              </h3>
              <p className="mt-2 text-sm leading-6 text-stone-600">
                We couldn’t load orders from your FoodieGo account. Please try
                again shortly. Your older browser-only orders are still shown
                separately below when available.
              </p>
            </div>
          ) : !orders?.length ? (
            <section className="rounded-3xl border border-orange-100 bg-white px-6 py-10 text-center shadow-sm sm:px-10">
              <p aria-hidden="true" className="text-5xl">
                🧾
              </p>
              <h3 className="mt-4 text-xl font-black">No database orders yet</h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-stone-500">
                Orders placed while signed in will appear here after they are
                saved to FoodieGo.
              </p>
              <Link
                href="/#menu"
                className="mt-6 inline-flex rounded-full bg-orange-500 px-6 py-3 font-bold text-white transition hover:bg-orange-600"
              >
                Explore the menu
              </Link>
            </section>
          ) : (
            <div className="space-y-4">
              {orders.map((order) => (
                <article
                  key={order.id}
                  className="rounded-3xl border border-orange-100/80 bg-white p-5 shadow-sm transition hover:shadow-md sm:p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
                        Database order reference
                      </p>
                      <h3 className="mt-1 break-all font-mono text-lg font-black text-orange-700">
                        {order.reference}
                      </h3>
                      <p className="mt-2 text-sm text-stone-500">
                        {formatOrderDate(order.created_at)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
                        Total
                      </p>
                      <p className="mt-1 text-lg font-black">
                        {currency.format(order.total)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 grid gap-4 border-t border-orange-100 pt-4 sm:grid-cols-[1fr_auto] sm:items-end">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
                        Restaurants and order statuses
                      </p>
                      <ul className="mt-2 space-y-2">
                        {order.restaurant_orders.map((restaurantOrder) => (
                          <li
                            key={restaurantOrder.id}
                            className="flex flex-wrap items-center justify-between gap-2 text-sm"
                          >
                            <span className="font-semibold">
                              {restaurantOrder.restaurants?.name ??
                                "Restaurant unavailable"}
                            </span>
                            <span className="flex flex-wrap items-center gap-2">
                              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800 ring-1 ring-amber-200">
                                {restaurantOrder.status}
                              </span>
                              <span className="text-xs font-semibold text-stone-600">
                                Payment status:{" "}
                                {restaurantOrder.payment_method === "cash_on_delivery"
                                  ? restaurantOrder.payment_received_at
                                    ? "Paid"
                                    : "Unpaid"
                                  : "Not tracked"}
                              </span>
                            </span>
                          </li>
                        ))}
                      </ul>
                      <p className="mt-3 text-sm text-stone-500">
                        Fulfillment:{" "}
                        <span className="font-semibold capitalize">
                          {order.fulfillment}
                        </span>
                      </p>
                      <p className="mt-1 text-sm text-stone-500">
                        Payment:{" "}
                        <span className="font-semibold text-stone-700">
                          {order.payment_method === "cash_on_delivery"
                            ? "Cash on Delivery"
                            : order.payment_method === "cash_on_pickup"
                              ? "Cash on Pickup"
                              : "Not recorded"}
                        </span>
                      </p>
                    </div>
                    <Link
                      href={`/orders/${encodeURIComponent(order.reference)}`}
                      className="inline-flex justify-center rounded-full border border-orange-200 px-5 py-2.5 text-sm font-bold text-orange-700 transition hover:bg-orange-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
                    >
                      View details
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <LegacyOrders />
      </div>
    </main>
  );
}
