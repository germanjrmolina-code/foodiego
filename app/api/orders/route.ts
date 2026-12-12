import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value
    )
  );
}

function isCheckoutPayload(value: unknown): value is {
  idempotencyKey: string;
  fulfillment: "delivery" | "pickup";
  paymentMethod: "cash_on_delivery" | "cash_on_pickup";
  customer: { full_name: string; phone: string; email: string };
  deliveryAddress: {
    street: string;
    city: string;
    postal_code: string;
  } | null;
  items: Array<{ product_id: string; quantity: number }>;
} {
  if (
    !isObject(value) ||
    !isUuid(value.idempotencyKey) ||
    (value.fulfillment !== "delivery" && value.fulfillment !== "pickup") ||
    (value.paymentMethod !== "cash_on_delivery" &&
      value.paymentMethod !== "cash_on_pickup") ||
    !isObject(value.customer) ||
    typeof value.customer.full_name !== "string" ||
    typeof value.customer.phone !== "string" ||
    typeof value.customer.email !== "string" ||
    !Array.isArray(value.items) ||
    value.items.length < 1 ||
    value.items.length > 50
  ) {
    return false;
  }

  if (
    (value.fulfillment === "delivery" &&
      value.paymentMethod !== "cash_on_delivery") ||
    (value.fulfillment === "pickup" &&
      value.paymentMethod !== "cash_on_pickup")
  ) {
    return false;
  }

  if (
    value.fulfillment === "delivery" &&
    (!isObject(value.deliveryAddress) ||
      typeof value.deliveryAddress.street !== "string" ||
      typeof value.deliveryAddress.city !== "string" ||
      typeof value.deliveryAddress.postal_code !== "string")
  ) {
    return false;
  }

  if (value.fulfillment === "pickup" && value.deliveryAddress !== null) {
    return false;
  }

  return value.items.every(
    (item) =>
      isObject(item) &&
      isUuid(item.product_id) &&
      typeof item.quantity === "number" &&
      Number.isSafeInteger(item.quantity) &&
      item.quantity >= 1 &&
      item.quantity <= 99
  );
}

export async function POST(request: NextRequest) {
  if (!getSupabaseConfig()) {
    return NextResponse.json(
      { error: "Supabase is not configured for this application." },
      { status: 503 }
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  if (!isCheckoutPayload(payload)) {
    return NextResponse.json(
      { error: "Checkout details are missing or invalid." },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data: claims, error: authError } = await supabase.auth.getClaims();
  if (authError) {
    console.error("Unable to verify the customer session for checkout.", authError);
    return NextResponse.json(
      { error: "We couldn't verify your sign-in. Please sign in again." },
      { status: 401 }
    );
  }
  if (!claims?.claims.sub) {
    return NextResponse.json(
      { error: "Sign in before placing a database order." },
      { status: 401 }
    );
  }

  const { data: orderId, error } = await supabase.rpc("place_order_with_payment", {
    p_idempotency_key: payload.idempotencyKey,
    p_fulfillment: payload.fulfillment,
    p_payment_method: payload.paymentMethod,
    p_customer: payload.customer,
    p_delivery_address: payload.deliveryAddress,
    p_items: payload.items,
  });

  if (error) {
    console.error("Supabase rejected the order submission.", error);
    const invalidRequest = error.code === "22023";
    const authenticationRequired = error.code === "28000";
    return NextResponse.json(
      {
        error: authenticationRequired
          ? "Your sign-in is required to place this order. Please sign in again."
          : invalidRequest
            ? "Some checkout details or menu items are invalid or unavailable. Review them and try again."
            : "We couldn't place your order. Please try again.",
      },
      {
        status: authenticationRequired ? 401 : invalidRequest ? 400 : 500,
      }
    );
  }

  if (!orderId) {
    console.error("Supabase order function returned no order ID.");
    return NextResponse.json(
      { error: "We couldn't confirm the saved order. Please retry this checkout." },
      { status: 500 }
    );
  }

  const { data: order, error: referenceError } = await supabase
    .from("orders")
    .select("reference")
    .eq("id", orderId)
    .single();

  if (referenceError || !order) {
    console.error(
      "Unable to retrieve the reference for the authenticated customer's order.",
      referenceError
    );
    return NextResponse.json(
      { error: "The order was saved, but we couldn't retrieve its reference. Retry safely." },
      { status: 500 }
    );
  }

  return NextResponse.json(
    { orderId, reference: order.reference },
    { status: 200 }
  );
}
