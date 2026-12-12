import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ManagementLayout } from "@/components/management/management-sidebar";
import RestaurantStaffManagement from "@/components/restaurant/restaurant-staff-management";
import { requireRestaurantMembership } from "@/lib/management/authorization";

export default function RestaurantStaffPage({
  params,
}: {
  params: Promise<{ restaurantId: string }>;
}) {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#fffaf3] p-8 text-stone-600">Loading staff information…</main>}>
      <RestaurantStaffContent params={params} />
    </Suspense>
  );
}

async function RestaurantStaffContent({
  params,
}: {
  params: Promise<{ restaurantId: string }>;
}) {
  await connection();
  const { restaurantId } = await params;
  const context = await requireRestaurantMembership(restaurantId, ["owner", "manager"], true);
  if (!context.user) redirect("/login");
  if (context.authorizationError || !context.membership) {
    return (
      <main className="min-h-screen bg-[#fffaf3] p-6">
        <section role="alert" className="mx-auto max-w-xl rounded-3xl border border-orange-100 bg-white p-8">
          <h1 className="text-2xl font-black">Restaurant access unavailable</h1>
          <p className="mt-3 text-sm text-stone-600">This account is not authorized to view that restaurant’s staff information.</p>
        </section>
      </main>
    );
  }

  const [restaurant, memberships] = await Promise.all([
    context.supabase.from("restaurants").select("name").eq("id", restaurantId).maybeSingle(),
    context.supabase.rpc("get_restaurant_staff", { target_restaurant_id: restaurantId }),
  ]);
  if (restaurant.error) console.error("Unable to load staff page restaurant.", restaurant.error);
  if (memberships.error) console.error("Unable to load restaurant staff memberships.", memberships.error);

  return (
    <ManagementLayout area="restaurant" active="Staff memberships" restaurantId={restaurantId} restaurantRole={context.membership.role}>
      <header className="mb-6">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-orange-600">Restaurant operations</p>
        <h1 className="mt-2 text-3xl font-black">{restaurant.data?.name ?? "Staff memberships"}</h1>
        <p className="mt-2 text-sm leading-6 text-stone-600">Owners can manage restaurant team roles. Managers can view the team but cannot make membership changes.</p>
      </header>
      {memberships.error ? (
        <div role="alert" className="rounded-2xl border border-red-200 bg-white p-6 text-red-800">Staff information could not be loaded.</div>
      ) : (
        <RestaurantStaffManagement
          restaurantId={restaurantId}
          currentUserId={context.user.id}
          canManageStaff={
            context.membership.role === "owner" &&
            !context.isPlatformAdminFallback
          }
          members={memberships.data ?? []}
        />
      )}
    </ManagementLayout>
  );
}
