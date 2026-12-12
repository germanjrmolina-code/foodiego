export const CART_STORAGE_KEY = "foodiego-cart";
export const ORDER_STORAGE_KEY = "foodiego-latest-order";

export type Cart = Record<string, number>;
export type FulfillmentMethod = "delivery" | "pickup";
export type OrderStatus =
  | "Pending"
  | "Confirmed"
  | "Preparing"
  | "Ready for Pickup"
  | "Out for Delivery"
  | "Completed"
  | "Cancelled";

export type DeliveryAddress = {
  street: string;
  city: string;
  postalCode: string;
};

export type OrderRecord = {
  reference: string;
  placedAt: string;
  status: OrderStatus;
  customer: {
    fullName: string;
    phone: string;
    email: string;
  };
  fulfillment: FulfillmentMethod;
  deliveryAddress: DeliveryAddress | null;
  items: Array<{
    id: string | number;
    name: string;
    emoji: string;
    price: number;
    quantity: number;
  }>;
  subtotal: number;
  deliveryFee: number;
  total: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isOrderStatus(value: unknown): value is OrderStatus {
  return (
    value === "Pending" ||
    value === "Confirmed" ||
    value === "Preparing" ||
    value === "Ready for Pickup" ||
    value === "Out for Delivery" ||
    value === "Completed" ||
    value === "Cancelled"
  );
}

export function parseStoredCart(raw: string | null): Cart {
  if (raw === null) {
    return {};
  }

  const parsed: unknown = JSON.parse(raw);
  if (!isRecord(parsed)) {
    throw new Error("Saved cart data must be an object.");
  }

  const cart: Cart = {};
  for (const [id, quantity] of Object.entries(parsed)) {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
    const isLegacyNumericId = /^\d+$/.test(id);
    if (
      (!isUuid && !isLegacyNumericId) ||
      typeof quantity !== "number" ||
      !Number.isSafeInteger(quantity) ||
      quantity < 1 ||
      quantity > 99
    ) {
      throw new Error("Saved cart contains an invalid item or quantity.");
    }

    const normalizedId = isUuid ? id.toLowerCase() : id;
    if (cart[normalizedId] !== undefined) {
      throw new Error("Saved cart contains duplicate item IDs.");
    }
    cart[normalizedId] = quantity;
  }

  return cart;
}

function parseOrder(value: unknown): OrderRecord {
  if (!isRecord(value) || !isRecord(value.customer) || !Array.isArray(value.items)) {
    throw new Error("Saved order data has an invalid format.");
  }

  const { customer } = value;
  const status = value.status === undefined ? "Pending" : value.status;

  if (
    typeof value.reference !== "string" ||
    typeof value.placedAt !== "string" ||
    !Number.isFinite(Date.parse(value.placedAt)) ||
    typeof customer.fullName !== "string" ||
    typeof customer.phone !== "string" ||
    typeof customer.email !== "string" ||
    (value.fulfillment !== "delivery" && value.fulfillment !== "pickup") ||
    typeof value.subtotal !== "number" ||
    !Number.isFinite(value.subtotal) ||
    typeof value.deliveryFee !== "number" ||
    !Number.isFinite(value.deliveryFee) ||
    typeof value.total !== "number" ||
    !Number.isFinite(value.total) ||
    !isOrderStatus(status)
  ) {
    throw new Error("Saved order data has invalid customer or total information.");
  }

  let deliveryAddress: DeliveryAddress | null = null;
  if (value.fulfillment === "delivery") {
    if (
      !isRecord(value.deliveryAddress) ||
      typeof value.deliveryAddress.street !== "string" ||
      typeof value.deliveryAddress.city !== "string" ||
      typeof value.deliveryAddress.postalCode !== "string"
    ) {
      throw new Error("Saved delivery address is invalid.");
    }

    deliveryAddress = {
      street: value.deliveryAddress.street,
      city: value.deliveryAddress.city,
      postalCode: value.deliveryAddress.postalCode,
    };
  }

  const items = value.items.map((item) => {
    if (
      !isRecord(item) ||
      !(
        (typeof item.id === "number" && Number.isSafeInteger(item.id)) ||
        (typeof item.id === "string" &&
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(item.id))
      ) ||
      typeof item.name !== "string" ||
      typeof item.emoji !== "string" ||
      typeof item.price !== "number" ||
      !Number.isFinite(item.price) ||
      typeof item.quantity !== "number" ||
      !Number.isSafeInteger(item.quantity) ||
      item.quantity < 1
    ) {
      throw new Error("Saved order contains an invalid item.");
    }

    return {
      id: typeof item.id === "string" ? item.id.toLowerCase() : item.id,
      name: item.name,
      emoji: item.emoji,
      price: item.price,
      quantity: item.quantity,
    };
  });

  if (items.length === 0) {
    throw new Error("Saved order has no items.");
  }

  return {
    reference: value.reference,
    placedAt: value.placedAt,
    status,
    customer: {
      fullName: customer.fullName,
      phone: customer.phone,
      email: customer.email,
    },
    fulfillment: value.fulfillment,
    deliveryAddress,
    items,
    subtotal: value.subtotal,
    deliveryFee: value.deliveryFee,
    total: value.total,
  };
}

export function parseStoredOrders(raw: string | null): OrderRecord[] {
  if (raw === null) {
    return [];
  }

  const parsed: unknown = JSON.parse(raw);
  if (Array.isArray(parsed)) {
    return parsed.map(parseOrder);
  }
  return [parseOrder(parsed)];
}

export function parseStoredOrder(raw: string | null): OrderRecord | null {
  const orders = parseStoredOrders(raw);
  return orders.at(-1) ?? null;
}
