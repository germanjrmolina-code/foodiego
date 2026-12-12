import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";

export default function ManagementPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#fffaf3] p-8 text-stone-600">
          Checking management access…
        </main>
      }
    >
      <ManagementEntry />
    </Suspense>
  );
}

async function ManagementEntry() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError) {
    console.error("Unable to verify the FoodieGo management entry session.", authError);
  }
  if (authError || !user) {
    redirect("/login");
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    console.error("Unable to read the FoodieGo management role.", profileError);
    return <ManagementEntryError />;
  }
  if (profile?.role === "platform_admin") {
    redirect("/admin/dashboard");
  }

  const { data: membership, error: membershipError } = await supabase
    .from("restaurant_staff")
    .select("id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (membershipError) {
    console.error("Unable to check FoodieGo restaurant membership.", membershipError);
    return <ManagementEntryError />;
  }
  if (membership) {
    redirect("/restaurant/dashboard");
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#fffaf3] px-5 py-10 text-[#29251f]">
      <section
        role="status"
        className="w-full max-w-xl rounded-3xl border border-orange-100 bg-white p-7 shadow-sm sm:p-10"
      >
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-orange-600">
          FoodieGo management
        </p>
        <h1 className="mt-2 text-3xl font-black">No management access</h1>
        <p className="mt-3 leading-6 text-stone-600">
          This account is not a platform administrator and has no restaurant
          staff memberships. Customer features remain available.
        </p>
        <Link
          href="/#menu"
          className="mt-6 inline-flex rounded-full bg-orange-500 px-6 py-3 font-bold text-white transition hover:bg-orange-600"
        >
          Return to FoodieGo
        </Link>
      </section>
    </main>
  );
}

function ManagementEntryError() {
  return (
    <main className="grid min-h-screen place-items-center bg-[#fffaf3] px-5 py-10 text-[#29251f]">
      <section role="alert" className="max-w-xl rounded-3xl border border-red-200 bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-black">Management access unavailable</h1>
        <p className="mt-3 leading-6 text-stone-600">
          We couldn’t verify your management role. Please try again later.
        </p>
      </section>
    </main>
  );
}
