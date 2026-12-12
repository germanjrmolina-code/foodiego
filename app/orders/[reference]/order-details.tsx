"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { refreshCustomerOrderStatuses } from "../actions";
import {
  ORDER_STORAGE_KEY,
  parseStoredOrders,
  type OrderRecord,
} from "@/lib/order-storage";
import type { Database } from "@/lib/database.types";

const currency = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
});

export type DatabaseOrderDetails = {
  reference: string;
  createdAt: string;
  fulfillment: Database["public"]["Enums"]["fulfillment_method"];
  paymentMethod: Database["public"]["Enums"]["payment_method"] | null;
  deliveryStreet: string | null;
  deliveryCity: string | null;
  deliveryPostalCode: string | null;
  subtotal: number;
  deliveryFee: number;
  total: number;
  restaurantOrders: Array<{
    id: string;
    reference: string;
    restaurantName: string | null;
    status: Database["public"]["Enums"]["restaurant_order_status"];
    subtotal: number;
    paymentMethod: Database["public"]["Enums"]["payment_method"] | null;
    paymentReceivedAt: string | null;
    items: Array<{
      id: string;
      name: string;
      unitPrice: number;
      quantity: number;
    }>;
  }>;
};

type OrderDetailsProps = {
  reference: string;
  databaseOrder: DatabaseOrderDetails | null;
  databaseError: boolean;
};

type LegacyOrderState = {
  reference: string;
  order: OrderRecord | null;
  loaded: boolean;
  error: string;
};

type OrderStatus = Database["public"]["Enums"]["restaurant_order_status"];

type StatusNotification = {
  id: string;
  message: string;
  kind: "progress" | "success" | "cancelled";
};

function statusNotificationMessage(
  restaurantName: string,
  status: OrderStatus
): string {
  switch (status) {
    case "Confirmed":
      return `${restaurantName} accepted your order.`;
    case "Preparing":
      return `${restaurantName} is preparing your order.`;
    case "Ready for Pickup":
      return `${restaurantName} marked your order ready for pickup.`;
    case "Out for Delivery":
      return `${restaurantName} marked your order out for delivery.`;
    case "Completed":
      return `${restaurantName} completed your order.`;
    case "Cancelled":
      return `${restaurantName} cancelled your order. Contact the restaurant if you need more information.`;
    case "Pending":
      return `${restaurantName} updated your order status to pending.`;
  }
}

function OrderProgress({
  status,
  fulfillment,
}: {
  status: OrderStatus;
  fulfillment: Database["public"]["Enums"]["fulfillment_method"];
}) {
  const steps: OrderStatus[] = [
    "Pending",
    "Confirmed",
    "Preparing",
    fulfillment === "pickup" ? "Ready for Pickup" : "Out for Delivery",
    "Completed",
  ];

  if (status === "Cancelled") {
    return (
      <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-800">
        This restaurant order was cancelled.
      </p>
    );
  }

  const activeStep = steps.indexOf(status);

  return (
    <ol
      aria-label="Restaurant order progress"
      className="mt-5 grid grid-cols-5 gap-1"
    >
      {steps.map((step, index) => {
        const complete = index <= activeStep;
        return (
          <li
            key={step}
            aria-current={index === activeStep ? "step" : undefined}
            className="min-w-0 text-center"
          >
            <span
              aria-hidden="true"
              className={`mx-auto flex h-7 w-7 items-center justify-center rounded-full text-xs font-black ${
                complete
                  ? "bg-orange-500 text-white"
                  : "bg-stone-100 text-stone-500"
              }`}
            >
              {index + 1}
            </span>
            <span
              className={`mt-2 block text-[10px] leading-4 sm:text-xs ${
                complete ? "font-bold text-orange-800" : "text-stone-500"
              }`}
            >
              {step}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function formatOrderDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : date.toLocaleString("en-PH", { timeZone: "Asia/Manila" });
}

function PageFrame({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-[#fffaf3] px-5 py-10 text-[#29251f] sm:px-8 sm:py-14">
      <div className="mx-auto max-w-3xl">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <Link href="/" className="text-2xl font-black tracking-tight">
            Foodie<span className="text-orange-500">Go.</span>
          </Link>
          <Link
            href="/orders"
            className="text-sm font-bold text-stone-600 transition hover:text-orange-600"
          >
            Order history
          </Link>
        </header>
        {children}
      </div>
    </main>
  );
}

export default function OrderDetails({
  reference,
  databaseOrder,
  databaseError,
}: OrderDetailsProps) {
  const [legacyState, setLegacyState] = useState<LegacyOrderState>({
    reference,
    order: null,
    loaded: false,
    error: "",
  });
  const [statuses, setStatuses] = useState<Record<string, OrderStatus>>(() =>
    Object.fromEntries(
      (databaseOrder?.restaurantOrders ?? []).map((restaurantOrder) => [
        restaurantOrder.id,
        restaurantOrder.status,
      ])
    )
  );
  const [statusNotifications, setStatusNotifications] = useState<
    StatusNotification[]
  >([]);
  const [refreshError, setRefreshError] = useState("");
  const notifiedChanges = useRef(new Set<string>());

  useEffect(() => {
    if (databaseOrder || databaseError) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      try {
        const orders = parseStoredOrders(
          window.localStorage.getItem(ORDER_STORAGE_KEY)
        );
        setLegacyState({
          reference,
          order:
            orders.find((savedOrder) => savedOrder.reference === reference) ??
            null,
          loaded: true,
          error: "",
        });
      } catch (error) {
        console.error("Unable to load FoodieGo legacy order details.", error);
        setLegacyState({
          reference,
          order: null,
          loaded: true,
          error:
            "We couldn’t read older order information saved in this browser. The stored data has not been deleted.",
        });
      }
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [reference, databaseOrder, databaseError]);

  useEffect(() => {
    if (!databaseOrder) {
      return;
    }

    let active = true;
    let requestInFlight = false;
    let timeoutId: number | undefined;
    const knownOrders = new Map(
      databaseOrder.restaurantOrders.map((restaurantOrder) => [
        restaurantOrder.id,
        restaurantOrder,
      ])
    );
    const knownStatuses = new Map(
      databaseOrder.restaurantOrders.map((restaurantOrder) => [
        restaurantOrder.id,
        restaurantOrder.status,
      ])
    );

    const refresh = async () => {
      if (!active || requestInFlight || document.visibilityState !== "visible") {
        return;
      }

      requestInFlight = true;
      try {
        const result = await refreshCustomerOrderStatuses(reference);
        if (!active) {
          return;
        }
        if (!result.success) {
          setRefreshError(result.message);
          return;
        }

        setRefreshError("");
        const nextStatuses: Record<string, OrderStatus> = {};
        const changes: StatusNotification[] = [];

        for (const updatedOrder of result.statuses) {
          if (!knownOrders.has(updatedOrder.id)) {
            continue;
          }

          nextStatuses[updatedOrder.id] = updatedOrder.status;
          const previousStatus = knownStatuses.get(updatedOrder.id);
          if (previousStatus && previousStatus !== updatedOrder.status) {
            const changeKey = `${updatedOrder.id}:${updatedOrder.status}`;
            if (!notifiedChanges.current.has(changeKey)) {
              notifiedChanges.current.add(changeKey);
              const restaurant = knownOrders.get(updatedOrder.id);
              const restaurantName =
                restaurant?.restaurantName ??
                updatedOrder.restaurantName ??
                "A restaurant";
              changes.push({
                id: changeKey,
                message: statusNotificationMessage(
                  restaurantName,
                  updatedOrder.status
                ),
                kind:
                  updatedOrder.status === "Cancelled"
                    ? "cancelled"
                    : updatedOrder.status === "Confirmed" ||
                        updatedOrder.status === "Completed"
                      ? "success"
                      : "progress",
              });
            }
          }
          knownStatuses.set(updatedOrder.id, updatedOrder.status);
        }

        setStatuses((current) => ({ ...current, ...nextStatuses }));
        if (changes.length > 0) {
          setStatusNotifications((current) =>
            [...current, ...changes].slice(-3)
          );
        }
      } catch (error) {
        console.error("Unable to refresh customer order statuses.", error);
        if (active) {
          setRefreshError(
            "Order status couldn’t be refreshed. Your displayed information is unchanged."
          );
        }
      } finally {
        requestInFlight = false;
      }
    };

    const scheduleRefresh = () => {
      if (!active || document.visibilityState !== "visible") {
        return;
      }
      timeoutId = window.setTimeout(() => {
        void refresh().finally(scheduleRefresh);
      }, 10_000);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        if (timeoutId !== undefined) {
          window.clearTimeout(timeoutId);
        }
        void refresh().finally(scheduleRefresh);
      } else if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
      }
    };

    void refresh().finally(scheduleRefresh);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      active = false;
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
      }
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [databaseOrder, reference]);

  useEffect(() => {
    if (statusNotifications.length === 0) {
      return;
    }
    const timeoutId = window.setTimeout(() => {
      setStatusNotifications((current) =>
        current.filter(
          (notification) =>
            !statusNotifications.some((notice) => notice.id === notification.id)
        )
      );
    }, 8_000);
    return () => window.clearTimeout(timeoutId);
  }, [statusNotifications]);

  if (databaseError) {
    return (
      <PageFrame>
        <section
          role="alert"
          className="mt-10 rounded-3xl border border-red-200 bg-white p-8 shadow-sm"
        >
          <h1 className="text-2xl font-black">Order details unavailable</h1>
          <p className="mt-3 leading-6 text-stone-600">
            We couldn’t load this order from FoodieGo. Please try again
            shortly. No order information has been changed.
          </p>
        </section>
      </PageFrame>
    );
  }

  if (databaseOrder) {
    return (
      <PageFrame>
        <section className="mt-10 overflow-hidden rounded-3xl border border-orange-100 bg-white shadow-sm">
          <div className="bg-[#ffead5] px-6 py-7 sm:px-9">
            <p className="text-xs font-bold uppercase tracking-wider text-stone-600">
              Database order reference
            </p>
            <h1 className="mt-1 break-all font-mono text-xl font-black text-orange-700">
              {databaseOrder.reference}
            </h1>
            <p className="mt-2 text-sm text-stone-600">
              {formatOrderDate(databaseOrder.createdAt)}
            </p>
          </div>

          <div className="space-y-7 p-6 sm:p-9">
            <p className="rounded-2xl bg-orange-50 p-4 text-sm leading-6 text-orange-900">
              This order was saved to your FoodieGo account. Each restaurant
              updates its own suborder status; there is no combined order
              status. Updates are checked automatically about every 10 seconds
              while this page is open.
            </p>
            {refreshError && (
              <p
                role="alert"
                className="rounded-xl bg-amber-50 p-4 text-sm leading-6 text-amber-900"
              >
                {refreshError}
              </p>
            )}
            {statusNotifications.length > 0 && (
              <div aria-live="polite" aria-atomic="false" className="space-y-2">
                {statusNotifications.map((notification) => (
                  <p
                    key={notification.id}
                    role={notification.kind === "cancelled" ? "alert" : "status"}
                    className={`rounded-xl border p-4 text-sm font-semibold ${
                      notification.kind === "cancelled"
                        ? "border-red-200 bg-red-50 text-red-900"
                        : notification.kind === "success"
                          ? "border-green-200 bg-green-50 text-green-900"
                          : "border-orange-200 bg-orange-50 text-orange-900"
                    }`}
                  >
                    {notification.message}
                  </p>
                ))}
              </div>
            )}

            <dl className="grid gap-4 rounded-2xl bg-[#fffaf3] p-4 text-sm sm:grid-cols-2 sm:p-5">
              <div>
                <dt className="font-bold text-stone-500">Fulfillment</dt>
                <dd className="mt-1 font-extrabold capitalize">
                  {databaseOrder.fulfillment}
                </dd>
              </div>
              <div>
                <dt className="font-bold text-stone-500">Payment method</dt>
                <dd className="mt-1 font-extrabold">
                  {databaseOrder.paymentMethod === "cash_on_delivery"
                    ? "Cash on Delivery"
                    : databaseOrder.paymentMethod === "cash_on_pickup"
                      ? "Cash on Pickup"
                      : "Not recorded"}
                </dd>
              </div>
              {databaseOrder.fulfillment === "delivery" && (
                <div>
                  <dt className="font-bold text-stone-500">Delivery address</dt>
                  <dd className="mt-1 font-semibold">
                    {[
                      databaseOrder.deliveryStreet,
                      databaseOrder.deliveryCity,
                      databaseOrder.deliveryPostalCode,
                    ]
                      .filter(Boolean)
                      .join(", ") || "Address unavailable"}
                  </dd>
                </div>
              )}
            </dl>

            <div>
              <h2 className="text-lg font-black">Restaurant orders</h2>
              <div className="mt-4 space-y-5">
                {databaseOrder.restaurantOrders.map((restaurantOrder) => (
                  <section
                    key={restaurantOrder.id}
                    className="rounded-2xl border border-orange-100 bg-white p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="font-extrabold">
                          {restaurantOrder.restaurantName ??
                            "Restaurant information unavailable"}
                        </h3>
                        <p className="mt-1 break-all font-mono text-xs text-stone-500">
                          {restaurantOrder.reference}
                        </p>
                      </div>
                      <span className="rounded-full bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 ring-1 ring-amber-200">
                        {statuses[restaurantOrder.id] ?? restaurantOrder.status}
                      </span>
                    </div>
                    <p className="mt-3 text-sm text-stone-600">
                      Payment status:{" "}
                      <span className="font-bold text-stone-800">
                        {restaurantOrder.paymentMethod === "cash_on_delivery"
                          ? restaurantOrder.paymentReceivedAt
                            ? "Paid"
                            : "Unpaid"
                          : "Not tracked"}
                      </span>
                    </p>
                    <OrderProgress
                      status={statuses[restaurantOrder.id] ?? restaurantOrder.status}
                      fulfillment={databaseOrder.fulfillment}
                    />

                    <ul className="mt-4 divide-y divide-orange-100">
                      {restaurantOrder.items.map((item) => (
                        <li
                          key={item.id}
                          className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-bold">{item.name}</p>
                            <p className="mt-1 text-sm text-stone-500">
                              {item.quantity} ×{" "}
                              {currency.format(item.unitPrice)}
                            </p>
                          </div>
                          <p className="shrink-0 font-extrabold">
                            {currency.format(item.quantity * item.unitPrice)}
                          </p>
                        </li>
                      ))}
                    </ul>

                    <div className="mt-4 flex justify-between border-t border-orange-100 pt-3 text-sm">
                      <span className="font-bold text-stone-600">
                        Restaurant subtotal
                      </span>
                      <span className="font-extrabold">
                        {currency.format(restaurantOrder.subtotal)}
                      </span>
                    </div>
                  </section>
                ))}
              </div>
            </div>

            <dl className="space-y-3 border-t border-orange-100 pt-5 text-sm">
              <div className="flex justify-between text-stone-600">
                <dt>Subtotal</dt>
                <dd>{currency.format(databaseOrder.subtotal)}</dd>
              </div>
              <div className="flex justify-between text-stone-600">
                <dt>Delivery fee</dt>
                <dd>{currency.format(databaseOrder.deliveryFee)}</dd>
              </div>
              <div className="flex justify-between border-t border-orange-100 pt-4 text-lg font-black">
                <dt>Total</dt>
                <dd className="text-orange-600">
                  {currency.format(databaseOrder.total)}
                </dd>
              </div>
            </dl>
          </div>
        </section>
      </PageFrame>
    );
  }

  const currentLegacyState =
    legacyState.reference === reference ? legacyState : null;

  if (!currentLegacyState?.loaded) {
    return (
      <PageFrame>
        <div
          role="status"
          className="mt-10 rounded-3xl border border-orange-100 bg-white p-8 text-stone-600 shadow-sm"
        >
          Checking for an older browser-only order…
        </div>
      </PageFrame>
    );
  }

  if (currentLegacyState.error) {
    return (
      <PageFrame>
        <section
          role="alert"
          className="mt-10 rounded-3xl border border-red-200 bg-white p-8 shadow-sm"
        >
          <h1 className="text-2xl font-black">Order details unavailable</h1>
          <p className="mt-3 leading-6 text-stone-600">
            {currentLegacyState.error}
          </p>
        </section>
      </PageFrame>
    );
  }

  const order = currentLegacyState.order;
  if (!order) {
    return (
      <PageFrame>
        <section className="mt-10 rounded-3xl border border-orange-100 bg-white p-8 shadow-sm sm:p-10">
          <p aria-hidden="true" className="text-5xl">
            🔎
          </p>
          <h1 className="mt-4 text-2xl font-black">Order not found</h1>
          <p className="mt-3 leading-6 text-stone-600">
            This reference isn’t available in your FoodieGo account or in the
            browser-only order summaries saved on this device.
          </p>
          <Link
            href="/orders"
            className="mt-6 inline-flex rounded-full bg-orange-500 px-6 py-3 font-bold text-white transition hover:bg-orange-600"
          >
            Back to order history
          </Link>
        </section>
      </PageFrame>
    );
  }

  return (
    <PageFrame>
      <section className="mt-10 overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-sm">
        <div className="bg-[#ffead5] px-6 py-7 sm:px-9">
          <p className="text-xs font-bold uppercase tracking-wider text-stone-600">
            Browser-only legacy reference
          </p>
          <h1 className="mt-1 break-all font-mono text-xl font-black text-orange-700">
            {order.reference}
          </h1>
          <p className="mt-2 text-sm text-stone-600">
            {formatOrderDate(order.placedAt)}
          </p>
        </div>

        <div className="space-y-7 p-6 sm:p-9">
          <p className="rounded-2xl bg-amber-50 p-4 text-sm leading-6 text-amber-900">
            This is a legacy summary saved only in this browser. It is not a
            database order, and its status is not updated by a restaurant.
          </p>

          <div className="grid gap-4 rounded-2xl bg-[#fffaf3] p-4 text-sm sm:grid-cols-2">
            <div>
              <p className="font-bold text-stone-500">Customer</p>
              <p className="mt-1 font-extrabold">{order.customer.fullName}</p>
            </div>
            <div>
              <p className="font-bold text-stone-500">Fulfillment</p>
              <p className="mt-1 font-extrabold capitalize">
                {order.fulfillment}
              </p>
            </div>
            <div>
              <p className="font-bold text-stone-500">Phone</p>
              <p className="mt-1 font-semibold">{order.customer.phone}</p>
            </div>
            <div>
              <p className="font-bold text-stone-500">Email</p>
              <p className="mt-1 break-all font-semibold">
                {order.customer.email}
              </p>
            </div>
            {order.deliveryAddress && (
              <div className="sm:col-span-2">
                <p className="font-bold text-stone-500">Delivery address</p>
                <p className="mt-1 font-semibold">
                  {order.deliveryAddress.street}, {order.deliveryAddress.city}{" "}
                  {order.deliveryAddress.postalCode}
                </p>
              </div>
            )}
          </div>

          <div>
            <h2 className="text-lg font-black">Saved items</h2>
            <ul className="mt-4 space-y-4">
              {order.items.map((item) => (
                <li key={item.id} className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#fff0df] text-2xl"
                  >
                    {item.emoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-bold">{item.name}</p>
                    <p className="text-sm text-stone-500">
                      {item.quantity} × {currency.format(item.price)}
                    </p>
                  </div>
                  <p className="font-extrabold">
                    {currency.format(item.quantity * item.price)}
                  </p>
                </li>
              ))}
            </ul>
          </div>

          <dl className="space-y-3 border-t border-orange-100 pt-5 text-sm">
            <div className="flex justify-between text-stone-600">
              <dt>Saved subtotal</dt>
              <dd>{currency.format(order.subtotal)}</dd>
            </div>
            <div className="flex justify-between text-stone-600">
              <dt>{order.fulfillment === "delivery" ? "Delivery fee" : "Pickup fee"}</dt>
              <dd>{currency.format(order.deliveryFee)}</dd>
            </div>
            <div className="flex justify-between border-t border-orange-100 pt-4 text-lg font-black">
              <dt>Saved total</dt>
              <dd className="text-orange-600">
                {currency.format(order.total)}
              </dd>
            </div>
          </dl>
        </div>
      </section>
    </PageFrame>
  );
}
