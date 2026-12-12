import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import AuthControls from "@/components/auth/auth-controls";
import OrderManagement, {
  type RestaurantOrder,
} from "@/components/restaurant/order-management";
import { createClient } from "@/lib/supabase/server";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default function RestaurantOrdersPage({
  params,
}: {
  params: Promise<{ restaurantId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#fffaf3] px-5 py-8 text-[#29251f] sm:px-8 sm:py-12">
          <div className="mx-auto max-w-6xl rounded-3xl border border-orange-100 bg-white p-8 text-stone-600 shadow-sm">
            Loading restaurant orders…
          </div>
        </main>
      }
    >
      <RestaurantOrdersContent params={params} />
    </Suspense>
  );
}

async function RestaurantOrdersContent({
  params,
}: {
  params: Promise<{ restaurantId: string }>;
}) {
  await connection();
  const { restaurantId } = await params;

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) {
    console.error("Unable to verify the restaurant orders session.", userError);
  }
  if (userError || !user) {
    redirect("/login");
  }

  if (!uuidPattern.test(restaurantId)) {
    return <InvalidRestaurantAddress />;
  }

  const { data: membership, error: membershipError } = await supabase
    .from("restaurant_staff")
    .select("id, role, restaurants(id, name)")
    .eq("user_id", user.id)
    .eq("restaurant_id", restaurantId)
    .maybeSingle();

  if (membershipError) {
    console.error("Unable to verify restaurant staff membership.", membershipError);
    return <OrdersLoadError />;
  }

  let isPlatformAdmin = false;
  if (!membership) {
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) {
      console.error("Unable to verify platform administrator access to restaurant orders.", profileError);
      return <OrdersLoadError />;
    }
    isPlatformAdmin = profile?.role === "platform_admin";
  }

  if (!membership && !isPlatformAdmin) {
    return <AccessDenied />;
  }

  let restaurantName = membership?.restaurants?.name ?? null;
  if (isPlatformAdmin && !restaurantName) {
    const { data: restaurant, error: restaurantError } = await supabase
      .from("restaurants")
      .select("name")
      .eq("id", restaurantId)
      .maybeSingle();
    if (restaurantError) {
      console.error("Unable to load the platform administrator's restaurant name.", restaurantError);
    }
    restaurantName = restaurant?.name ?? null;
  }

  const { data: rows, error: ordersError } = await supabase
    .from("restaurant_orders")
    .select(
      "id, order_reference, created_at, fulfillment, payment_method, payment_received_at, customer_name, customer_phone, delivery_street, delivery_city, delivery_postal_code, status, subtotal, order_items(id, product_name, unit_price, quantity)"
    )
    .eq("restaurant_id", restaurantId)
    .order("created_at", { ascending: false });

  if (ordersError) {
    console.error("Unable to load restaurant-scoped orders.", {
      message: ordersError.message,
      code: ordersError.code,
      details: ordersError.details,
      hint: ordersError.hint,
    });
  }

  const orders: RestaurantOrder[] = (rows ?? []).map((row) => ({
    id: row.id,
    reference: row.order_reference,
    createdAt: row.created_at,
    fulfillment: row.fulfillment,
    paymentMethod: row.payment_method,
    paymentReceivedAt: row.payment_received_at,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    deliveryStreet: row.delivery_street,
    deliveryCity: row.delivery_city,
    deliveryPostalCode: row.delivery_postal_code,
    status: row.status,
    subtotal: row.subtotal,
    items: row.order_items.map((item) => ({
      id: item.id,
      name: item.product_name,
      unitPrice: item.unit_price,
      quantity: item.quantity,
    })),
  }));

  return (
    <main className="min-h-screen bg-[#fffaf3] px-5 py-8 text-[#29251f] sm:px-8 sm:py-12">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <Link href="/" className="text-2xl font-black tracking-tight">
            Foodie<span className="text-orange-500">Go.</span>
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/restaurant/dashboard"
              className="rounded-full px-3 py-2 text-sm font-bold text-stone-600 transition hover:bg-orange-50 hover:text-orange-700"
            >
              All restaurants
            </Link>
            <AuthControls />
          </div>
        </header>

        <div className="mt-10 sm:mt-14">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-orange-600">
            Restaurant operations
          </p>
          <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">
            {restaurantName ?? "Restaurant orders"}
          </h1>
          <p className="mt-2 text-sm text-stone-600">
            {isPlatformAdmin ? (
              <>You have <span className="font-bold">platform administrator</span> access.</>
            ) : (
              <>You have <span className="font-bold capitalize">{membership?.role}</span> access to this restaurant.</>
            )}
          </p>
        </div>

        {ordersError ? (
          <OrdersLoadError />
        ) : (
          <OrderManagement
            restaurantId={restaurantId}
            orders={orders}
          />
        )}
      </div>
    </main>
  );
}

function AccessDenied() {
  return (
    <main className="min-h-screen bg-[#fffaf3] px-5 py-10 text-[#29251f] sm:px-8 sm:py-14">
      <section
        role="alert"
        className="mx-auto max-w-2xl rounded-3xl border border-orange-100 bg-white p-7 shadow-sm sm:p-10"
      >
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-orange-600">
          Restaurant operations
        </p>
        <h1 className="mt-2 text-2xl font-black">Access not available</h1>
        <p className="mt-3 leading-6 text-stone-600">
          This account does not have a staff membership for the requested
          restaurant. Restaurant staff access must be assigned by an owner or
          platform administrator.
        </p>
        <Link
          href="/restaurant/dashboard"
          className="mt-6 inline-flex rounded-full bg-orange-500 px-6 py-3 font-bold text-white transition hover:bg-orange-600"
        >
          Return to your restaurants
        </Link>
      </section>
    </main>
  );
}

function InvalidRestaurantAddress() {
  return (
    <main className="min-h-screen bg-[#fffaf3] px-5 py-10 text-[#29251f] sm:px-8 sm:py-14">
      <section
        role="alert"
        className="mx-auto max-w-2xl rounded-3xl border border-orange-100 bg-white p-7 shadow-sm sm:p-10"
      >
        <h1 className="text-2xl font-black">Invalid restaurant link</h1>
        <p className="mt-3 leading-6 text-stone-600">
          This page requires the restaurant ID in the address, not its URL slug.
          Choose a restaurant from the operations dashboard and try again.
        </p>
        <Link
          href="/restaurant/dashboard"
          className="mt-6 inline-flex rounded-full bg-orange-500 px-6 py-3 font-bold text-white transition hover:bg-orange-600"
        >
          Return to restaurants
        </Link>
      </section>
    </main>
  );
}

function OrdersLoadError() {
  return (
    <section
      role="alert"
      className="mt-8 rounded-3xl border border-red-200 bg-white p-6 shadow-sm sm:p-8"
    >
      <h2 className="text-lg font-extrabold">Orders unavailable</h2>
      <p className="mt-2 text-sm leading-6 text-stone-600">
        We couldn’t load or verify this restaurant’s orders. Please try again
        later.
      </p>
    </section>
  );
}
