"use server";

import type { Database } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";

type OrderStatus = Database["public"]["Enums"]["restaurant_order_status"];

type OrderStatusResult =
  | {
      success: true;
      statuses: Array<{
        id: string;
        restaurantName: string | null;
        status: OrderStatus;
      }>;
    }
  | { success: false; message: string };

export async function refreshCustomerOrderStatuses(
  reference: string
): Promise<OrderStatusResult> {
  if (
    typeof reference !== "string" ||
    reference.length < 1 ||
    reference.length > 100
  ) {
    return { success: false, message: "This order reference is invalid." };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError) {
    console.error("Unable to verify the customer for order status refresh.", authError);
  }
  if (authError || !user) {
    return {
      success: false,
      message: "Your session could not be verified. Sign in again to refresh this order.",
    };
  }

  const { data: order, error } = await supabase
    .from("orders")
    .select("restaurant_orders(id, status, restaurants(name))")
    .eq("customer_id", user.id)
    .eq("reference", reference)
    .maybeSingle();

  if (error) {
    console.error("Unable to refresh customer order statuses.", error);
    return {
      success: false,
      message:
        "Order status couldn’t be refreshed. Your displayed information is unchanged.",
    };
  }
  if (!order) {
    return {
      success: false,
      message: "This order is no longer available to your account.",
    };
  }

  return {
    success: true,
    statuses: order.restaurant_orders.map((restaurantOrder) => ({
      id: restaurantOrder.id,
      restaurantName: restaurantOrder.restaurants?.name ?? null,
      status: restaurantOrder.status,
    })),
  };
}
