import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import {
  ManagementLayout,
} from "@/components/management/management-sidebar";
import { createClient } from "@/lib/supabase/server";

export default function RestaurantDashboardPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#fffaf3] px-5 py-10 text-[#29251f] sm:px-8 sm:py-14">
          <div className="mx-auto max-w-5xl rounded-3xl border border-orange-100 bg-white p-8 text-stone-600 shadow-sm">
            Loading restaurant dashboard…
          </div>
        </main>
      }
    >
      <RestaurantDashboardContent />
    </Suspense>
  );
}

async function RestaurantDashboardContent() {
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) {
    console.error("Unable to verify the restaurant dashboard session.", userError);
  }
  if (userError || !user) {
    redirect("/login");
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    console.error("Unable to verify the restaurant dashboard role.", profileError);
    return (
      <ManagementLayout area="admin" active="Restaurants">
        <p role="alert" className="rounded-2xl border border-red-200 bg-white p-6 text-red-800">
          Restaurant access could not be verified.
        </p>
      </ManagementLayout>
    );
  }

  if (profile?.role === "platform_admin") {
    const { data: restaurants, error: restaurantsError } = await supabase
      .from("restaurants")
      .select("id, name, slug, city, is_active")
      .order("name");

    if (restaurantsError) {
      console.error("Unable to load restaurants for the platform administrator.", restaurantsError);
      return (
        <ManagementLayout area="admin" active="Restaurants">
          <p role="alert" className="rounded-2xl border border-red-200 bg-white p-6 text-red-800">
            Restaurants could not be loaded. Please try again later.
          </p>
        </ManagementLayout>
      );
    }

    return (
      <ManagementLayout area="admin" active="Restaurants">
        <section className="rounded-3xl border border-orange-100/80 bg-white p-6 shadow-sm sm:p-9">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-orange-600">
            Platform administration
          </p>
          <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">
            Restaurant operations
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-stone-600 sm:text-base">
            Choose a restaurant to review its incoming orders. Restaurant links use the
            restaurant ID, not its URL slug.
          </p>
          {!restaurants.length ? (
            <p className="mt-7 rounded-2xl bg-[#fffaf3] p-5 text-sm text-stone-600">
              No restaurants are available.
            </p>
          ) : (
            <ul className="mt-8 grid gap-4 md:grid-cols-2">
              {restaurants.map((restaurant) => (
                <li key={restaurant.id}>
                  <Link
                    href={`/restaurant/${encodeURIComponent(restaurant.id)}/orders`}
                    className="block rounded-2xl border border-orange-100 bg-[#fffaf3] p-5 transition hover:border-orange-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600 sm:p-6"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="text-xl font-black">{restaurant.name}</h2>
                        {restaurant.city && (
                          <p className="mt-1 text-sm text-stone-500">{restaurant.city}</p>
                        )}
                      </div>
                      <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-bold text-orange-800">
                        {restaurant.is_active ? "Active" : "Inactive"}
                      </span>
                    </div>
                    <span className="mt-6 inline-flex items-center gap-2 text-sm font-extrabold text-orange-700">
                      Open restaurant orders <span aria-hidden="true">→</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </ManagementLayout>
    );
  }

  const { data: memberships, error: membershipsError } = await supabase
    .from("restaurant_staff")
    .select("id, restaurant_id, role, restaurants(id, name, slug, city)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });

  if (membershipsError) {
    console.error("Unable to load restaurant staff memberships.", membershipsError);
  }

  return (
    <ManagementLayout area="restaurant" active="Overview">
      <section className="rounded-3xl border border-orange-100/80 bg-white p-6 shadow-sm sm:p-9">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-orange-600">
            Restaurant operations
          </p>
          <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">
            Your restaurants
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-stone-600 sm:text-base">
            Choose a restaurant you are assigned to manage to review its
            incoming orders and update their restaurant-specific statuses.
          </p>

          {membershipsError ? (
            <div
              role="alert"
              className="mt-7 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm leading-6 text-red-800"
            >
              We couldn’t load your restaurant access. Please try again later.
            </div>
          ) : !memberships?.length ? (
            <div
              role="status"
              className="mt-7 rounded-2xl border border-amber-200 bg-amber-50 p-5"
            >
              <h2 className="font-extrabold text-amber-950">
                No restaurant memberships found
              </h2>
              <p className="mt-2 text-sm leading-6 text-amber-900">
                This account is signed in, but it does not have a restaurant
                staff membership. Ask a restaurant owner or platform
                administrator to assign your account before using the
                operations dashboard.
              </p>
            </div>
          ) : (
            <ul className="mt-8 grid gap-4 md:grid-cols-2">
              {memberships.map((membership) => {
                const restaurant = membership.restaurants;
                return (
                  <li key={membership.id}>
                    <Link
                      href={`/restaurant/${encodeURIComponent(membership.restaurant_id)}/orders`}
                      className="group flex h-full flex-col rounded-2xl border border-orange-100 bg-[#fffaf3] p-5 transition hover:-translate-y-0.5 hover:border-orange-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600 sm:p-6"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h2 className="text-xl font-black">
                            {restaurant?.name ?? "Restaurant"}
                          </h2>
                          {restaurant?.city && (
                            <p className="mt-1 text-sm text-stone-500">
                              {restaurant.city}
                            </p>
                          )}
                        </div>
                        <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-bold capitalize text-orange-800">
                          {membership.role}
                        </span>
                      </div>
                      <span className="mt-6 inline-flex items-center gap-2 text-sm font-extrabold text-orange-700 group-hover:text-orange-800">
                        Open restaurant orders
                        <span aria-hidden="true">→</span>
                      </span>
                    </Link>
                    <RestaurantStats
                      restaurantId={membership.restaurant_id}
                      role={membership.role}
                    />
                  </li>
                );
              })}
            </ul>
          )}
      </section>
    </ManagementLayout>
  );
}

async function RestaurantStats({
  restaurantId,
  role,
}: {
  restaurantId: string;
  role: string;
}) {
  const supabase = await createClient();
  const [orders, products, categories] = await Promise.all([
    supabase
      .from("restaurant_orders")
      .select("id", { count: "exact", head: true })
      .eq("restaurant_id", restaurantId),
    supabase
      .from("products")
      .select("id", { count: "exact", head: true })
      .eq("restaurant_id", restaurantId),
    supabase
      .from("categories")
      .select("id", { count: "exact", head: true })
      .eq("restaurant_id", restaurantId),
  ]);
  if (orders.error) console.error("Unable to count restaurant orders.", orders.error);
  if (products.error) console.error("Unable to count restaurant products.", products.error);
  if (categories.error) console.error("Unable to count restaurant categories.", categories.error);

  return (
    <div className="mt-4 rounded-2xl border border-orange-100 bg-white p-4">
      <p className="text-xs font-bold uppercase tracking-wide text-stone-500">
        Your access: <span className="capitalize">{role}</span>
      </p>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        {[
          ["Orders", orders.count],
          ["Products", products.count],
          ["Categories", categories.count],
        ].map(([label, count]) => (
          <div key={String(label)} className="rounded-xl bg-[#fffaf3] p-2">
            <p className="text-lg font-black text-orange-700">
              {count ?? "—"}
            </p>
            <p className="text-xs font-semibold text-stone-500">{label}</p>
          </div>
        ))}
      </div>
      <nav aria-label={`Manage ${role} restaurant`} className="mt-3 flex flex-wrap gap-2 text-xs font-bold">
        <Link href={`/restaurant/${restaurantId}/history`} className="text-orange-700 hover:underline">History</Link>
        <Link href={`/restaurant/${restaurantId}/catalog`} className="text-orange-700 hover:underline">Catalog</Link>
        {role === "owner" || role === "manager" ? (
          <>
            <Link href={`/restaurant/${restaurantId}/staff`} className="text-orange-700 hover:underline">Staff</Link>
            <Link href={`/restaurant/${restaurantId}/settings`} className="text-orange-700 hover:underline">Settings</Link>
          </>
        ) : null}
      </nav>
    </div>
  );
}
