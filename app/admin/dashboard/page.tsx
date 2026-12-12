import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ManagementLayout } from "@/components/management/management-sidebar";
import { requireAdmin } from "@/lib/management/authorization";

const metrics = [
  ["Restaurants", "restaurants"],
  ["Customer profiles", "profiles"],
  ["Products", "products"],
  ["Categories", "categories"],
  ["Parent orders", "orders"],
] as const;

export default function AdminDashboardPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#fffaf3] p-8 text-stone-600">
          Loading platform overview…
        </main>
      }
    >
      <AdminOverview />
    </Suspense>
  );
}

async function AdminOverview() {
  await connection();
  const context = await requireAdmin();
  if (context.authorizationError) {
    return <OverviewError />;
  }

  const results = await Promise.all(
    metrics.map(([, table]) => {
      if (table === "profiles") {
        return context.supabase
          .from("profiles")
          .select("id", { count: "exact", head: true })
          .eq("role", "customer");
      }
      if (table === "restaurants") {
        return context.supabase
          .from("restaurants")
          .select("id", { count: "exact", head: true });
      }
      if (table === "products") {
        return context.supabase
          .from("products")
          .select("id", { count: "exact", head: true });
      }
      if (table === "categories") {
        return context.supabase
          .from("categories")
          .select("id", { count: "exact", head: true });
      }
      return context.supabase
        .from("orders")
        .select("id", { count: "exact", head: true });
    })
  );
  const failed = results.some((result) => result.error);
  if (failed) {
    for (const result of results) {
      if (result.error) {
        console.error("Unable to load a FoodieGo platform metric.", result.error);
      }
    }
  }

  return (
    <ManagementLayout area="admin" active="Overview">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-orange-600">
            Platform administrator
          </p>
          <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">
            Platform overview
          </h1>
          <p className="mt-2 text-sm text-stone-600">
            Platform-wide counts and operational management.
          </p>
        </div>
        <p className="text-sm font-semibold text-stone-500">
          Signed in as {context.user?.email ?? "administrator"}
        </p>
      </header>

      {failed ? (
        <div role="alert" className="mt-7 rounded-2xl border border-red-200 bg-white p-5 text-sm text-red-800">
          Some overview metrics couldn’t be loaded. Check access and refresh the page.
        </div>
      ) : (
        <section aria-label="Platform totals" className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {metrics.map(([label], index) => (
            <article key={label} className="rounded-2xl border border-orange-100 bg-white p-5 shadow-sm">
              <p className="text-sm font-bold text-stone-500">{label}</p>
              <p className="mt-2 text-3xl font-black text-orange-700">
                {results[index].count ?? 0}
              </p>
            </article>
          ))}
        </section>
      )}

      <section className="mt-8 rounded-3xl border border-orange-100 bg-white p-5 shadow-sm sm:p-7">
        <h2 className="text-xl font-black">Platform management</h2>
        <p className="mt-2 text-sm leading-6 text-stone-600">
          Manage platform data supported by the current database policies.
          Customer account credentials and administrator promotion are not
          available here.
        </p>
        <nav aria-label="Platform administration sections" className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[
            ["Restaurants", "/admin/restaurants", "Review and manage restaurant records."],
            ["Staff memberships", "/admin/staff", "Review and assign restaurant roles."],
            ["Customer profiles", "/admin/customers", "View permitted customer profile fields."],
            ["Products & categories", "/admin/catalog", "Review platform catalog records."],
            ["Orders", "/admin/orders", "Monitor parent and restaurant orders."],
          ].map(([label, href, description]) => (
            <Link key={href} href={href} className="rounded-2xl bg-[#fffaf3] p-4 transition hover:bg-orange-50 focus-visible:outline-2 focus-visible:outline-orange-600">
              <span className="font-extrabold text-stone-900">{label}</span>
              <span className="mt-1 block text-sm leading-5 text-stone-600">{description}</span>
            </Link>
          ))}
        </nav>
      </section>
    </ManagementLayout>
  );
}

function OverviewError() {
  return (
    <div role="alert" className="min-h-screen bg-[#fffaf3] p-8 text-red-800">
      Administrator access could not be verified.
    </div>
  );
}
