import { connection } from "next/server";
import { Suspense } from "react";
import { ManagementLayout } from "@/components/management/management-sidebar";
import RestaurantCatalog from "@/components/restaurant/restaurant-catalog";
import { requireRestaurantMembership } from "@/lib/management/authorization";

export default function RestaurantCatalogPage({
  params,
}: {
  params: Promise<{ restaurantId: string }>;
}) {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#fffaf3] p-8 text-stone-600">Loading catalog…</main>}>
      <RestaurantCatalogContent params={params} />
    </Suspense>
  );
}

async function RestaurantCatalogContent({
  params,
}: {
  params: Promise<{ restaurantId: string }>;
}) {
  await connection();
  const { restaurantId } = await params;
  const context = await requireRestaurantMembership(restaurantId, undefined, true);

  if (context.authorizationError) {
    return <AccessMessage error />;
  }
  if (!context.membership) {
    return <AccessMessage />;
  }

  const [restaurant, categories, products] = await Promise.all([
    context.supabase.from("restaurants").select("name").eq("id", restaurantId).maybeSingle(),
    context.supabase.from("categories").select("id, name, slug, is_active").eq("restaurant_id", restaurantId).order("display_order"),
    context.supabase.from("products").select("id, category_id, name, description, price, image_path, is_available").eq("restaurant_id", restaurantId).order("name"),
  ]);
  if (restaurant.error) console.error("Unable to load restaurant catalog header.", restaurant.error);
  if (categories.error) console.error("Unable to load restaurant categories.", categories.error);
  if (products.error) console.error("Unable to load restaurant products.", products.error);
  const dataError = restaurant.error || categories.error || products.error;

  return (
    <ManagementLayout area="restaurant" active="Products & categories" restaurantId={restaurantId} restaurantRole={context.membership.role}>
      <header className="mb-6">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-orange-600">Restaurant catalog</p>
        <h1 className="mt-2 text-3xl font-black">{restaurant.data?.name ?? "Products & categories"}</h1>
        <p className="mt-2 text-sm text-stone-600">Your membership role is <span className="font-bold capitalize">{context.membership.role}</span>.</p>
      </header>
      {dataError ? (
        <div role="alert" className="rounded-2xl border border-red-200 bg-white p-6 text-red-800">Catalog records could not be loaded.</div>
      ) : (
        <RestaurantCatalog
          restaurantId={restaurantId}
          role={context.membership.role}
          categories={categories.data ?? []}
          products={products.data ?? []}
        />
      )}
    </ManagementLayout>
  );
}

function AccessMessage({ error = false }: { error?: boolean }) {
  return (
    <main className="min-h-screen bg-[#fffaf3] p-6">
      <section role="alert" className="mx-auto max-w-xl rounded-3xl border border-orange-100 bg-white p-8">
        <h1 className="text-2xl font-black">{error ? "Access could not be verified" : "Restaurant access denied"}</h1>
        <p className="mt-3 text-sm leading-6 text-stone-600">This account is not authorized to view that restaurant catalog.</p>
      </section>
    </main>
  );
}
