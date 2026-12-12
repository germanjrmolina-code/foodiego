import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import AuthControls from "@/components/auth/auth-controls";
import ProfileEditor from "@/components/profile/profile-editor";
import { createClient } from "@/lib/supabase/server";

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#fffaf3] px-5 py-10 text-[#29251f] sm:px-8 sm:py-14">
          <div className="mx-auto max-w-3xl rounded-3xl border border-orange-100 bg-white p-8 text-stone-600 shadow-sm">
            Loading your profile…
          </div>
        </main>
      }
    >
      <ProfileContent />
    </Suspense>
  );
}

async function ProfileContent() {
  await connection();

  const supabase = await createClient();
  let user: Awaited<ReturnType<typeof supabase.auth.getUser>>["data"]["user"];
  let userError: Awaited<ReturnType<typeof supabase.auth.getUser>>["error"];
  try {
    const result = await supabase.auth.getUser();
    user = result.data.user;
    userError = result.error;
  } catch (error) {
    if (error instanceof Error && error.name === "AuthSessionMissingError") {
      redirect("/login");
    }
    throw error;
  }

  if (userError) {
    console.error("Unable to verify the FoodieGo profile session.", userError);
  }
  if (userError || !user) {
    redirect("/login");
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("full_name, phone")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    console.error("Unable to load the signed-in FoodieGo customer profile.", profileError);
  }

  return (
    <main className="min-h-screen bg-[#fffaf3] px-5 py-8 text-[#29251f] sm:px-8 sm:py-12">
      <div className="mx-auto max-w-3xl">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <Link href="/" className="text-2xl font-black tracking-tight">
            Foodie<span className="text-orange-500">Go.</span>
          </Link>
          <AuthControls />
        </header>

        <section className="mt-10 rounded-3xl border border-orange-100/80 bg-white p-6 shadow-sm sm:mt-14 sm:p-9">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-orange-600">
            Customer account
          </p>
          <h1 className="mt-2 text-3xl font-black tracking-tight">Your profile</h1>
          <p className="mt-2 text-sm leading-6 text-stone-600">
            Update the contact details used for your FoodieGo orders.
          </p>

          {profileError ? (
            <div
              role="alert"
              className="mt-7 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm leading-6 text-red-800"
            >
              We couldn’t load your profile details. Your sign-in is still active; try refreshing this page.
            </div>
          ) : !profile ? (
            <div
              role="status"
              className="mt-7 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm leading-6 text-amber-900"
            >
              Your account is signed in, but its customer profile hasn’t appeared yet. Please refresh shortly or contact support.
            </div>
          ) : (
            <ProfileEditor
              email={user.email ?? ""}
              fullName={profile.full_name ?? ""}
              phone={profile.phone ?? ""}
            />
          )}
        </section>
      </div>
    </main>
  );
}
