import { redirect } from "next/navigation";
import type { Database } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";

export type PlatformRole = Database["public"]["Enums"]["platform_role"];
export type RestaurantStaffRole =
  Database["public"]["Enums"]["restaurant_staff_role"];

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function getVerifiedUser() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error) {
    console.error("Unable to verify the FoodieGo management session.", error);
    return { supabase, user: null, error };
  }

  return { supabase, user, error: null };
}

export async function requireAdmin() {
  const context = await getVerifiedUser();
  if (!context.user) {
    redirect("/login");
  }

  const { data: profile, error } = await context.supabase
    .from("profiles")
    .select("role")
    .eq("id", context.user.id)
    .maybeSingle();

  if (error) {
    console.error("Unable to verify FoodieGo platform administrator role.", error);
    return { ...context, profileRole: null, authorizationError: true as const };
  }
  if (profile?.role !== "platform_admin") {
    redirect("/management");
  }

  return {
    ...context,
    profileRole: profile.role,
    authorizationError: false as const,
  };
}

export async function requireRestaurantMembership(
  restaurantId: string,
  allowedRoles?: readonly RestaurantStaffRole[],
  allowPlatformAdmin = false
) {
  const context = await getVerifiedUser();
  if (!context.user) {
    redirect("/login");
  }
  if (!UUID_PATTERN.test(restaurantId)) {
    return {
      ...context,
      membership: null,
      isPlatformAdminFallback: false,
      authorizationError: false as const,
    };
  }

  const { data: membership, error } = await context.supabase
    .from("restaurant_staff")
    .select("id, restaurant_id, user_id, role, created_at")
    .eq("restaurant_id", restaurantId)
    .eq("user_id", context.user.id)
    .maybeSingle();

  if (error) {
    console.error("Unable to verify FoodieGo restaurant membership.", error);
    return {
      ...context,
      membership: null,
      isPlatformAdminFallback: false,
      authorizationError: true as const,
    };
  }
  if (!membership && allowPlatformAdmin) {
    const { data: profile, error: profileError } = await context.supabase
      .from("profiles")
      .select("role")
      .eq("id", context.user.id)
      .maybeSingle();
    if (profileError) {
      console.error("Unable to verify platform administrator restaurant access.", profileError);
      return {
        ...context,
        membership: null,
        isPlatformAdminFallback: false,
        authorizationError: true as const,
      };
    }
    if (profile?.role === "platform_admin") {
      return {
        ...context,
        membership: {
          id: "00000000-0000-0000-0000-000000000000",
          restaurant_id: restaurantId,
          user_id: context.user.id,
          role: "owner" as RestaurantStaffRole,
          created_at: new Date(0).toISOString(),
        },
        isPlatformAdminFallback: true,
        authorizationError: false as const,
      };
    }
  }
  if (!membership || (allowedRoles && !allowedRoles.includes(membership.role))) {
    return {
      ...context,
      membership: null,
      isPlatformAdminFallback: false,
      authorizationError: false as const,
    };
  }

  return {
    ...context,
    membership,
    isPlatformAdminFallback: false,
    authorizationError: false as const,
  };
}

export async function requireAdminForAction() {
  const { supabase, user, error: userError } = await getVerifiedUser();
  if (!user || userError) {
    return { supabase, user: null, error: "Please sign in with an administrator account." };
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (error) {
    console.error("Unable to verify administrator access for a management action.", error);
    return { supabase, user: null, error: "Administrator access could not be verified." };
  }
  if (profile?.role !== "platform_admin") {
    return { supabase, user: null, error: "Administrator access is required." };
  }

  return { supabase, user, error: null };
}

export async function requireRestaurantForAction(
  restaurantId: string,
  allowedRoles?: readonly RestaurantStaffRole[],
  allowPlatformAdmin = false
) {
  const { supabase, user, error: userError } = await getVerifiedUser();
  if (!user || userError) {
    return { supabase, user: null, membership: null, error: "Please sign in to continue." };
  }
  if (!UUID_PATTERN.test(restaurantId)) {
    return { supabase, user: null, membership: null, error: "The restaurant selection is invalid." };
  }

  const { data: membership, error } = await supabase
    .from("restaurant_staff")
    .select("id, restaurant_id, user_id, role, created_at")
    .eq("restaurant_id", restaurantId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    console.error("Unable to verify restaurant access for a management action.", error);
    return { supabase, user: null, membership: null, error: "Restaurant access could not be verified." };
  }
  const hasAllowedMembership =
    membership !== null &&
    (!allowedRoles || allowedRoles.includes(membership.role));
  if (!hasAllowedMembership && allowPlatformAdmin) {
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) {
      console.error("Unable to verify platform administrator access for a restaurant action.", profileError);
      return {
        supabase,
        user: null,
        membership: null,
        error: "Platform administrator access could not be verified.",
      };
    }
    if (profile?.role === "platform_admin") {
      return { supabase, user, membership, error: null };
    }
  }

  if (!hasAllowedMembership) {
    return { supabase, user: null, membership: null, error: "You don’t have permission to manage this restaurant." };
  }

  return { supabase, user, membership, error: null };
}
