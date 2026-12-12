"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type AuthStatus = "loading" | "signed-out" | "signed-in";

export default function AuthControls() {
  const router = useRouter();
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [hasRestaurantAccess, setHasRestaurantAccess] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};

    void Promise.resolve()
      .then(() => {
        if (!active) {
          return;
        }

        const supabase = createClient();
        let accessRequest = 0;
        const checkRestaurantAccess = async (
          session: Awaited<ReturnType<typeof supabase.auth.getSession>>["data"]["session"]
        ) => {
          const request = ++accessRequest;
          if (!session) {
            if (active && request === accessRequest) {
              setHasRestaurantAccess(false);
            }
            return;
          }

          try {
            const [profileResult, membershipResult] = await Promise.all([
              supabase
                .from("profiles")
                .select("role")
                .eq("id", session.user.id)
                .maybeSingle(),
              supabase
                .from("restaurant_staff")
                .select("id")
                .eq("user_id", session.user.id)
                .limit(1)
                .maybeSingle(),
            ]);

            if (!active || request !== accessRequest) {
              return;
            }
            if (profileResult.error || membershipResult.error) {
              if (profileResult.error) {
                console.error("Unable to verify platform administrator navigation access.", profileResult.error);
              }
              if (membershipResult.error) {
                console.error("Unable to verify restaurant membership navigation access.", membershipResult.error);
              }
              setHasRestaurantAccess(false);
              return;
            }
            setHasRestaurantAccess(
              profileResult.data?.role === "platform_admin" ||
                membershipResult.data !== null
            );
          } catch (error) {
            console.error("Unable to verify FoodieGo restaurant navigation access.", error);
            if (active && request === accessRequest) {
              setHasRestaurantAccess(false);
            }
          }
        };
        const {
          data: { subscription },
        } = supabase.auth.onAuthStateChange((_event, session) => {
          if (active) {
            setStatus(session ? "signed-in" : "signed-out");
            void checkRestaurantAccess(session);
          }
        });
        unsubscribe = () => subscription.unsubscribe();

        return supabase.auth.getSession().then(({ data, error }) => {
          if (!active) {
            return;
          }
          if (error) {
            console.error("Unable to read the FoodieGo navigation session.", error);
            setErrorMessage("Sign-in status could not be checked.");
          }
          setStatus(data.session ? "signed-in" : "signed-out");
          void checkRestaurantAccess(data.session);
        });
      })
      .catch((error: unknown) => {
        console.error("Unable to initialize FoodieGo authentication controls.", error);
        if (active) {
          setErrorMessage("Authentication is not configured in this environment.");
          setStatus("signed-out");
        }
      });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  async function signOut() {
    setSigningOut(true);
    setErrorMessage("");
    try {
      const { error } = await createClient().auth.signOut();
      if (error) {
        console.error("Unable to sign out of FoodieGo.", error);
        setErrorMessage("We couldn't sign you out. Please try again.");
        return;
      }
      setStatus("signed-out");
      router.refresh();
    } catch (error) {
      console.error("Unable to complete FoodieGo sign out.", error);
      setErrorMessage("We couldn't sign you out. Please try again.");
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-center gap-2 text-sm font-bold">
      {status === "loading" ? (
        <span role="status" className="px-2 py-2 text-stone-500">
          Checking account…
        </span>
      ) : status === "signed-in" ? (
        <>
          {hasRestaurantAccess && (
            <Link
              href="/restaurant/dashboard"
              className="rounded-full bg-orange-100 px-3 py-2 text-orange-900 transition hover:bg-orange-200"
            >
              Restaurant Dashboard
            </Link>
          )}
          <Link
            href="/management"
            className="rounded-full px-3 py-2 text-stone-700 transition hover:bg-orange-50 hover:text-orange-700"
          >
            Management
          </Link>
          <Link
            href="/profile"
            className="rounded-full px-3 py-2 text-stone-700 transition hover:bg-orange-50 hover:text-orange-700"
          >
            Profile
          </Link>
          <button
            type="button"
            onClick={signOut}
            disabled={signingOut}
            className="rounded-full border border-orange-200 px-4 py-2 text-stone-700 transition hover:bg-orange-50 hover:text-orange-700 disabled:opacity-60"
          >
            {signingOut ? "Signing out…" : "Log out"}
          </button>
        </>
      ) : (
        <>
          <Link
            href="/login"
            className="rounded-full px-3 py-2 text-stone-700 transition hover:bg-orange-50 hover:text-orange-700"
          >
            Login
          </Link>
          <Link
            href="/register"
            className="rounded-full border border-orange-300 px-4 py-2 text-orange-700 transition hover:bg-orange-50"
          >
            Register
          </Link>
        </>
      )}
      {errorMessage && (
        <span role="alert" className="basis-full text-center text-xs text-red-700">
          {errorMessage}
        </span>
      )}
    </div>
  );
}
