import { connection } from "next/server";
import { Suspense } from "react";
import { ManagementLayout } from "@/components/management/management-sidebar";
import RestaurantSettings from "@/components/restaurant/restaurant-settings";
import { requireRestaurantMembership } from "@/lib/management/authorization";

export default function RestaurantSettingsPage({
  params,
}: {
  params: Promise<{ restaurantId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#fffaf3] p-8 text-stone-600">
          Loading restaurant settings…
        </main>
      }
    >
      <RestaurantSettingsContent params={params} />
    </Suspense>
  );
}

async function RestaurantSettingsContent({
  params,
}: {
  params: Promise<{ restaurantId: string }>;
}) {
  await connection();
  const { restaurantId } = await params;
  const context = await requireRestaurantMembership(restaurantId, [
    "owner",
    "manager",
  ], true);

  if (context.authorizationError) {
    return <AccessMessage error />;
  }
  if (!context.membership) {
    return <AccessMessage />;
  }

  const { data: restaurant, error } = await context.supabase
    .from("restaurants")
    .select("name, slug, city")
    .eq("id", restaurantId)
    .maybeSingle();

  if (error || !restaurant) {
    return <AccessMessage error />;
  }

  return (
    <ManagementLayout
      area="restaurant"
      active="Restaurant settings"
      restaurantId={restaurantId}
      restaurantRole={context.membership.role}
    >
      <header className="mb-6">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-orange-600">
          Restaurant operations
        </p>
        <h1 className="mt-2 text-3xl font-black">{restaurant.name}</h1>
        <p className="mt-2 text-sm text-stone-600">
          Signed in with{" "}
          <span className="font-bold capitalize">{context.membership.role}</span>{" "}
          access.
        </p>
      </header>

      <section className="rounded-3xl border border-orange-100/80 bg-white p-5 shadow-sm sm:p-7">
        <h2 className="text-xl font-black">Restaurant settings</h2>
        <p className="mt-2 text-sm leading-6 text-stone-600">
          Update the restaurant name, public slug, and city. Active status and
          platform-administration settings remain controlled by platform
          administrators.
        </p>
        <RestaurantSettings
          restaurantId={restaurantId}
          name={restaurant.name}
          slug={restaurant.slug}
          city={restaurant.city}
        />
      </section>
    </ManagementLayout>
  );
}

function AccessMessage({ error = false }: { error?: boolean }) {
  return (
    <main className="min-h-screen bg-[#fffaf3] p-6">
      <section
        role="alert"
        className="mx-auto max-w-xl rounded-3xl border border-orange-100 bg-white p-8"
      >
        <h1 className="text-2xl font-black">
          {error ? "Settings could not be loaded" : "Restaurant access denied"}
        </h1>
        <p className="mt-3 text-sm leading-6 text-stone-600">
          {error
            ? "This account could not access the restaurant settings. Please try again."
            : "Only restaurant owners and managers can edit restaurant settings."}
        </p>
      </section>
    </main>
  );
}
