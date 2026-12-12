"use server";

import { revalidatePath } from "next/cache";
import type { Database } from "@/lib/database.types";
import {
  requireRestaurantForAction,
  UUID_PATTERN,
} from "@/lib/management/authorization";

type RestaurantOrderStatus =
  Database["public"]["Enums"]["restaurant_order_status"];
type StaffRole = Database["public"]["Enums"]["restaurant_staff_role"];
type ActionResult =
  | { success: true; message: string }
  | { success: false; message: string };
type StaffManagementResult =
  | { success: true; message: string }
  | { success: false; message: string };

const statuses = [
  "Pending",
  "Confirmed",
  "Preparing",
  "Ready for Pickup",
  "Out for Delivery",
  "Completed",
  "Cancelled",
] as const satisfies readonly RestaurantOrderStatus[];

function isRestaurantOrderStatus(
  value: string
): value is RestaurantOrderStatus {
  return statuses.some((status) => status === value);
}

export async function updateRestaurantSettings(
  restaurantId: string,
  formData: FormData
): Promise<ActionResult> {
  const name = String(formData.get("name") ?? "").trim().slice(0, 200);
  const slug = String(formData.get("slug") ?? "")
    .trim()
    .toLowerCase()
    .slice(0, 100);
  const city = String(formData.get("city") ?? "").trim().slice(0, 100);

  if (
    !UUID_PATTERN.test(restaurantId) ||
    !name ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
  ) {
    return {
      success: false,
      message: "Enter a restaurant name and a valid URL slug.",
    };
  }

  const authorization = await requireRestaurantForAction(restaurantId, [
    "owner",
    "manager",
  ], true);
  if (authorization.error) {
    return { success: false, message: authorization.error };
  }

  const { data: duplicate, error: duplicateError } = await authorization.supabase
    .from("restaurants")
    .select("id")
    .eq("slug", slug)
    .neq("id", restaurantId)
    .maybeSingle();
  if (duplicateError) {
    console.error("Unable to check for duplicate restaurant slugs.", duplicateError);
    return { success: false, message: "The restaurant slug could not be verified." };
  }
  if (duplicate) {
    return {
      success: false,
      message: "This restaurant slug is already in use. Choose another slug.",
    };
  }

  const { error } = await authorization.supabase
    .from("restaurants")
    .update({ name, slug, city })
    .eq("id", restaurantId);
  if (error) {
    console.error("Unable to update restaurant settings.", error);
    return {
      success: false,
      message:
        error.code === "23505"
          ? "This restaurant slug is already in use. Choose another slug."
          : "The restaurant settings could not be saved.",
    };
  }

  revalidatePath(`/restaurant/${restaurantId}/settings`);
  revalidatePath(`/restaurant/${restaurantId}/catalog`);
  revalidatePath(`/restaurant/${restaurantId}/orders`);
  revalidatePath(`/restaurant/${restaurantId}/history`);
  revalidatePath("/restaurant/dashboard");
  revalidatePath("/admin/restaurants");
  revalidatePath("/admin/catalog");
  revalidatePath("/");
  return { success: true, message: "Restaurant settings saved successfully." };
}

export async function addRestaurantStaffMember(
  restaurantId: string,
  formData: FormData
): Promise<StaffManagementResult> {
  const email = String(formData.get("email") ?? "").trim();
  const role = String(formData.get("role") ?? "");

  if (
    !UUID_PATTERN.test(restaurantId) ||
    !email ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return { success: false, message: "Enter a valid registered email address." };
  }
  if (role !== "manager" && role !== "staff") {
    return { success: false, message: "Choose either manager or staff." };
  }

  const authorization = await requireRestaurantForAction(restaurantId, ["owner"], true);
  if (authorization.error) {
    return { success: false, message: authorization.error };
  }

  const { error } = await authorization.supabase.rpc(
    "add_restaurant_staff_by_email",
    {
      target_restaurant_id: restaurantId,
      target_email: email,
      target_role: role,
    }
  );
  if (error) {
    console.error("Unable to add a restaurant staff member.", error);
    if (error.code === "23505") {
      return {
        success: false,
        message: "This account is already a member of the restaurant.",
      };
    }
    if (error.code === "P0002") {
      return {
        success: false,
        message: "No registered account was found for that email address.",
      };
    }
    if (error.code === "42501") {
      return {
        success: false,
        message: "Only the restaurant owner can add staff.",
      };
    }
    return { success: false, message: "The staff member could not be added." };
  }

  revalidateStaffPaths(restaurantId);
  return { success: true, message: "Staff member added successfully." };
}

export async function updateRestaurantStaffRole(
  restaurantId: string,
  membershipId: string,
  role: StaffRole
): Promise<StaffManagementResult> {
  if (
    !UUID_PATTERN.test(restaurantId) ||
    !UUID_PATTERN.test(membershipId) ||
    (role !== "manager" && role !== "staff")
  ) {
    return { success: false, message: "The staff role update is invalid." };
  }

  const authorization = await requireRestaurantForAction(restaurantId, ["owner"], true);
  if (authorization.error) {
    return { success: false, message: authorization.error };
  }
  const { supabase, user } = authorization;
  if (!user) {
    return { success: false, message: "Your session could not be verified." };
  }

  const { data: target, error: targetError } = await supabase
    .from("restaurant_staff")
    .select("user_id, role")
    .eq("id", membershipId)
    .eq("restaurant_id", restaurantId)
    .maybeSingle();
  if (targetError || !target) {
    if (targetError) console.error("Unable to find the restaurant staff member to update.", targetError);
    return { success: false, message: "The staff membership could not be found." };
  }
  if (target.user_id === user.id || target.role === "owner") {
    return { success: false, message: "The owner role cannot be changed here." };
  }

  const { error } = await supabase.rpc("update_restaurant_staff_role", {
    target_restaurant_id: restaurantId,
    target_membership_id: membershipId,
    target_role: role,
  });
  if (error) {
    console.error("Unable to update a restaurant staff role.", error);
    return { success: false, message: "The staff role could not be updated." };
  }

  revalidateStaffPaths(restaurantId);
  return { success: true, message: "Staff role updated successfully." };
}

export async function removeRestaurantStaffMember(
  restaurantId: string,
  membershipId: string
): Promise<StaffManagementResult> {
  if (!UUID_PATTERN.test(restaurantId) || !UUID_PATTERN.test(membershipId)) {
    return {
      success: false,
      message: "The staff membership selection is invalid.",
    };
  }

  const authorization = await requireRestaurantForAction(restaurantId, ["owner"], true);
  if (authorization.error) {
    return { success: false, message: authorization.error };
  }
  const { supabase, user } = authorization;
  if (!user) {
    return { success: false, message: "Your session could not be verified." };
  }

  const { data: target, error: targetError } = await supabase
    .from("restaurant_staff")
    .select("user_id, role")
    .eq("id", membershipId)
    .eq("restaurant_id", restaurantId)
    .maybeSingle();
  if (targetError || !target) {
    if (targetError) console.error("Unable to find the restaurant staff member to remove.", targetError);
    return { success: false, message: "The staff membership could not be found." };
  }
  if (target.user_id === user.id || target.role === "owner") {
    return {
      success: false,
      message: "You cannot remove an owner through staff management.",
    };
  }

  const { error } = await supabase.rpc("remove_restaurant_staff_member", {
    target_restaurant_id: restaurantId,
    target_membership_id: membershipId,
  });
  if (error) {
    console.error("Unable to remove a restaurant staff member.", error);
    return { success: false, message: "The staff membership could not be removed." };
  }

  revalidateStaffPaths(restaurantId);
  return { success: true, message: "Staff member removed successfully." };
}

function revalidateStaffPaths(restaurantId: string) {
  revalidatePath(`/restaurant/${restaurantId}/staff`);
  revalidatePath("/restaurant/dashboard");
  revalidatePath("/admin/staff");
}

export async function updateRestaurantOrderStatus(
  restaurantId: string,
  restaurantOrderId: string,
  nextStatus: string
): Promise<ActionResult> {
  if (
    !UUID_PATTERN.test(restaurantId) ||
    !UUID_PATTERN.test(restaurantOrderId) ||
    !isRestaurantOrderStatus(nextStatus)
  ) {
    return {
      success: false,
      message: "That order update is invalid. Refresh the page and try again.",
    };
  }

  const authorization = await requireRestaurantForAction(restaurantId, [
    "owner",
    "manager",
    "staff",
  ], true);
  if (authorization.error) {
    return { success: false, message: authorization.error };
  }
  const { supabase } = authorization;

  const { data: restaurantOrder, error: restaurantOrderError } = await supabase
    .from("restaurant_orders")
    .select("id")
    .eq("id", restaurantOrderId)
    .eq("restaurant_id", restaurantId)
    .maybeSingle();

  if (restaurantOrderError) {
    console.error(
      "Unable to verify restaurant order ownership for a status update.",
      restaurantOrderError
    );
    return {
      success: false,
      message: "We couldn’t verify this order. Please refresh and try again.",
    };
  }
  if (!restaurantOrder) {
    return {
      success: false,
      message:
        "This order does not belong to the selected restaurant or is no longer available.",
    };
  }

  const { error: updateError } = await supabase.rpc(
    "update_restaurant_order_status",
    {
      p_restaurant_order_id: restaurantOrderId,
      p_next_status: nextStatus,
    }
  );

  if (updateError) {
    console.error("Restaurant order status update was rejected.", updateError);
    if (updateError.code === "42501" || updateError.code === "P0002") {
      return {
        success: false,
        message:
          "This order is no longer available to you. Refresh the order list and try again.",
      };
    }
    if (updateError.code === "22023") {
      return {
        success: false,
        message:
          "That status change is not allowed now. The order may have changed; refresh and try again.",
      };
    }
    return {
      success: false,
      message: "We couldn’t update this order. Please try again.",
    };
  }

  revalidatePath(`/restaurant/${restaurantId}/orders`);
  revalidatePath("/restaurant/dashboard");
  return { success: true, message: "Order status updated successfully." };
}

export async function recordRestaurantCodPayment(
  restaurantId: string,
  restaurantOrderId: string
): Promise<ActionResult> {
  if (!UUID_PATTERN.test(restaurantId) || !UUID_PATTERN.test(restaurantOrderId)) {
    return { success: false, message: "The payment recording request is invalid." };
  }

  const authorization = await requireRestaurantForAction(
    restaurantId,
    ["owner", "manager", "staff"],
    true
  );
  if (authorization.error) {
    return { success: false, message: authorization.error };
  }

  const { error } = await authorization.supabase.rpc(
    "record_restaurant_cod_payment",
    {
      p_restaurant_id: restaurantId,
      p_restaurant_order_id: restaurantOrderId,
    }
  );
  if (error) {
    console.error("Unable to record restaurant COD payment.", error);
    if (error.code === "42501") {
      return { success: false, message: "You don’t have permission to record this payment." };
    }
    if (error.code === "23505") {
      return { success: false, message: "This COD payment has already been recorded." };
    }
    if (error.code === "22023") {
      return {
        success: false,
        message: "Only completed Cash on Delivery orders can be marked as paid.",
      };
    }
    if (error.code === "P0002") {
      return { success: false, message: "This order is not available for this restaurant." };
    }
    return { success: false, message: "The payment could not be recorded. Please try again." };
  }

  revalidatePath(`/restaurant/${restaurantId}/orders`);
  revalidatePath(`/restaurant/${restaurantId}/history`);
  revalidatePath("/admin/orders");
  return { success: true, message: "Cash on Delivery payment recorded." };
}
