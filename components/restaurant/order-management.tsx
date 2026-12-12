"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import type { Database } from "@/lib/database.types";
import {
  recordRestaurantCodPayment,
  updateRestaurantOrderStatus,
} from "@/app/restaurant/actions";

type Fulfillment = Database["public"]["Enums"]["fulfillment_method"];
type OrderStatus = Database["public"]["Enums"]["restaurant_order_status"];

export type RestaurantOrder = {
  id: string;
  reference: string;
  createdAt: string;
  fulfillment: Fulfillment;
  paymentMethod: Database["public"]["Enums"]["payment_method"] | null;
  paymentReceivedAt: string | null;
  customerName: string;
  customerPhone: string;
  deliveryStreet: string | null;
  deliveryCity: string | null;
  deliveryPostalCode: string | null;
  status: OrderStatus;
  subtotal: number;
  items: Array<{
    id: string;
    name: string;
    unitPrice: number;
    quantity: number;
  }>;
};

type StatusFilter = OrderStatus | "All";

const statuses: OrderStatus[] = [
  "Pending",
  "Confirmed",
  "Preparing",
  "Ready for Pickup",
  "Out for Delivery",
  "Completed",
  "Cancelled",
];

const currency = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
});

function formatOrderDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : date.toLocaleString("en-PH", { timeZone: "Asia/Manila" });
}

function allowedNextStatuses(order: RestaurantOrder): OrderStatus[] {
  switch (order.status) {
    case "Pending":
      return ["Confirmed", "Cancelled"];
    case "Confirmed":
      return ["Preparing", "Cancelled"];
    case "Preparing":
      return order.fulfillment === "pickup"
        ? ["Ready for Pickup", "Cancelled"]
        : ["Out for Delivery", "Cancelled"];
    case "Ready for Pickup":
    case "Out for Delivery":
      return ["Completed", "Cancelled"];
    case "Completed":
    case "Cancelled":
      return [];
  }
}

export default function OrderManagement({
  restaurantId,
  orders,
}: {
  restaurantId: string;
  orders: RestaurantOrder[];
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<StatusFilter>("All");
  const [feedback, setFeedback] = useState<{
    orderId: string;
    kind: "success" | "error";
    message: string;
  } | null>(null);
  const [pendingOrderId, setPendingOrderId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [newOrderNotice, setNewOrderNotice] = useState("");
  const knownOrderIds = useRef(new Set(orders.map((order) => order.id)));
  const [isRefreshing, startRefreshTransition] = useTransition();

  useEffect(() => {
    const newOrders = orders.filter(
      (order) => !knownOrderIds.current.has(order.id)
    );
    if (!newOrders.length) {
      return;
    }

    newOrders.forEach((order) => knownOrderIds.current.add(order.id));
    setFilter("All");
    const references = newOrders
      .slice(0, 3)
      .map((order) => order.reference)
      .join(", ");
    const remaining = newOrders.length - 3;
    setNewOrderNotice(
      newOrders.length === 1
        ? `New order received: ${references}`
        : `${newOrders.length} new orders received: ${references}${
            remaining > 0 ? ` and ${remaining} more` : ""
          }`
    );
  }, [orders]);

  useEffect(() => {
    const refreshQueue = () => {
      if (document.visibilityState === "visible") {
        router.refresh();
      }
    };
    const intervalId = window.setInterval(refreshQueue, 30_000);
    document.addEventListener("visibilitychange", refreshQueue);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", refreshQueue);
    };
  }, [router]);

  const visibleOrders =
    filter === "All"
      ? orders
      : orders.filter((order) => order.status === filter);

  function updateStatus(order: RestaurantOrder, nextStatus: OrderStatus) {
    if (pendingOrderId) {
      return;
    }

    setPendingOrderId(order.id);
    setFeedback(null);
    startTransition(async () => {
      try {
        const result = await updateRestaurantOrderStatus(
          restaurantId,
          order.id,
          nextStatus
        );
        if (!result.success) {
          setFeedback({
            orderId: order.id,
            kind: "error",
            message: result.message,
          });
          return;
        }

        const needsCodReceipt =
          nextStatus === "Completed" &&
          order.fulfillment === "delivery" &&
          order.paymentMethod === "cash_on_delivery" &&
          !order.paymentReceivedAt;
        setFeedback({
          orderId: order.id,
          kind: "success",
          message: needsCodReceipt
            ? "Order status updated to Completed. Record COD payment after cash has been received."
            : `Order status updated to ${nextStatus}.`,
        });
        router.refresh();
      } catch (error) {
        console.error("Unable to submit the restaurant order update.", error);
        setFeedback({
          orderId: order.id,
          kind: "error",
          message: "We couldn’t update this order. Please try again.",
        });
      } finally {
        setPendingOrderId(null);
      }
    });
  }

  function recordCodPayment(order: RestaurantOrder) {
    if (
      pendingOrderId ||
      order.status !== "Completed" ||
      order.fulfillment !== "delivery" ||
      order.paymentMethod !== "cash_on_delivery" ||
      order.paymentReceivedAt
    ) {
      return;
    }
    if (
      !window.confirm(
        `Confirm that Cash on Delivery was collected for order ${order.reference}?`
      )
    ) {
      return;
    }

    setPendingOrderId(order.id);
    setFeedback(null);
    startTransition(async () => {
      try {
        const result = await recordRestaurantCodPayment(restaurantId, order.id);
        setFeedback({
          orderId: order.id,
          kind: result.success ? "success" : "error",
          message: result.message,
        });
        if (result.success) router.refresh();
      } catch (error) {
        console.error("Unable to record the restaurant COD payment.", error);
        setFeedback({
          orderId: order.id,
          kind: "error",
          message: "The payment could not be recorded. Please try again.",
        });
      } finally {
        setPendingOrderId(null);
      }
    });
  }

  return (
    <section className="mt-8">
      <div className="rounded-3xl border border-orange-100 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-orange-600">
              Order queue
            </p>
            <h2 className="mt-1 text-2xl font-black">Incoming orders</h2>
            <p className="mt-1 text-sm text-stone-600">
              New orders are checked automatically every 30 seconds while this
              queue is open.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-stone-500">
              {orders.length} {orders.length === 1 ? "order" : "orders"}
            </p>
            <button
              type="button"
              onClick={() => startRefreshTransition(() => router.refresh())}
              disabled={isPending || isRefreshing}
              className="rounded-full border border-orange-200 px-4 py-2 text-xs font-bold text-orange-800 transition hover:bg-orange-50 disabled:opacity-60"
            >
              {isRefreshing ? "Refreshing…" : "Refresh orders"}
            </button>
          </div>
        </div>

        <div className="mt-5">
          <label
            htmlFor="order-status-filter"
            className="text-sm font-bold text-stone-700"
          >
            Filter by restaurant status
          </label>
          <select
            id="order-status-filter"
            value={filter}
            onChange={(event) => setFilter(event.target.value as StatusFilter)}
            className="mt-2 block w-full rounded-xl border border-orange-100 bg-white px-4 py-3 text-sm font-semibold text-stone-800 outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-100 sm:max-w-xs"
          >
            <option value="All">All statuses</option>
            {statuses.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </div>
      </div>

      {newOrderNotice && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-green-200 bg-green-50 p-4 text-sm text-green-900">
          <p role="status" aria-live="polite" className="font-semibold">
            {newOrderNotice}
          </p>
          <button
            type="button"
            onClick={() => setNewOrderNotice("")}
            className="rounded-full px-3 py-1 font-bold text-green-900 underline underline-offset-2"
          >
            Dismiss
          </button>
        </div>
      )}

      {orders.length === 0 ? (
        <div className="mt-5 rounded-3xl border border-orange-100 bg-white px-6 py-12 text-center shadow-sm">
          <p aria-hidden="true" className="text-5xl">
            🧾
          </p>
          <h3 className="mt-4 text-xl font-black">No incoming orders yet</h3>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-stone-500">
            New orders for this restaurant will appear here when customers
            complete checkout.
          </p>
        </div>
      ) : visibleOrders.length === 0 ? (
        <div className="mt-5 rounded-3xl border border-orange-100 bg-white p-7 text-center text-sm text-stone-600 shadow-sm">
          No orders currently have the status “{filter}”.
        </div>
      ) : (
        <div className="mt-5 space-y-5">
          {visibleOrders.map((order) => {
            const nextStatuses = allowedNextStatuses(order);
            const feedbackForOrder =
              feedback?.orderId === order.id ? feedback : null;
            const address = [
              order.deliveryStreet,
              order.deliveryCity,
              order.deliveryPostalCode,
            ]
              .filter(Boolean)
              .join(", ");

            return (
              <article
                key={order.id}
                className="overflow-hidden rounded-3xl border border-orange-100 bg-white shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 bg-[#ffead5] px-5 py-5 sm:px-7">
                  <div className="min-w-0">
                    <p className="text-xs font-bold uppercase tracking-wider text-stone-600">
                      Restaurant order reference
                    </p>
                    <h3 className="mt-1 break-all font-mono text-lg font-black text-orange-800">
                      {order.reference}
                    </h3>
                    <p className="mt-1 text-sm text-stone-600">
                      {formatOrderDate(order.createdAt)}
                    </p>
                  </div>
                  <span className="rounded-full bg-white px-3 py-1.5 text-xs font-bold text-orange-900 ring-1 ring-orange-200">
                    {order.status}
                  </span>
                </div>

                <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_minmax(15rem,0.65fr)]">
                  <div>
                    <h4 className="text-sm font-extrabold uppercase tracking-wide text-stone-500">
                      Customer and fulfillment
                    </h4>
                    <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                      <div>
                        <dt className="font-semibold text-stone-500">Name</dt>
                        <dd className="mt-0.5 break-words font-bold">
                          {order.customerName}
                        </dd>
                      </div>
                      <div>
                        <dt className="font-semibold text-stone-500">Phone</dt>
                        <dd className="mt-0.5 break-words font-bold">
                          <a
                            href={`tel:${order.customerPhone}`}
                            className="underline decoration-orange-300 underline-offset-2 hover:text-orange-700"
                          >
                            {order.customerPhone}
                          </a>
                        </dd>
                      </div>
                      <div>
                        <dt className="font-semibold text-stone-500">
                          Fulfillment
                        </dt>
                        <dd className="mt-0.5 font-bold capitalize">
                          {order.fulfillment}
                        </dd>
                      </div>
                      <div>
                        <dt className="font-semibold text-stone-500">
                          Payment method
                        </dt>
                        <dd className="mt-0.5 font-bold">
                          {order.paymentMethod === "cash_on_delivery"
                            ? "Cash on Delivery"
                            : order.paymentMethod === "cash_on_pickup"
                              ? "Cash on Pickup"
                              : "Not recorded"}
                        </dd>
                      </div>
                      <div>
                        <dt className="font-semibold text-stone-500">
                          Payment status
                        </dt>
                        <dd className="mt-0.5 font-bold">
                          {order.paymentMethod === "cash_on_delivery"
                            ? order.paymentReceivedAt
                              ? "Paid"
                              : "Unpaid"
                            : "Not recorded"}
                        </dd>
                      </div>
                      {order.fulfillment === "delivery" && (
                        <div className="sm:col-span-2">
                          <dt className="font-semibold text-stone-500">
                            Delivery address
                          </dt>
                          <dd className="mt-0.5 break-words font-bold">
                            {address || "Address unavailable"}
                          </dd>
                        </div>
                      )}
                    </dl>

                    <h4 className="mt-6 text-sm font-extrabold uppercase tracking-wide text-stone-500">
                      Items
                    </h4>
                    {order.items.length ? (
                      <ul className="mt-2 divide-y divide-orange-100">
                        {order.items.map((item) => (
                          <li
                            key={item.id}
                            className="flex items-start gap-3 py-3 first:pt-0"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="font-bold">{item.name}</p>
                              <p className="mt-0.5 text-sm text-stone-500">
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
                    ) : (
                      <p className="mt-2 text-sm text-stone-500">
                        No item details are available for this order.
                      </p>
                    )}
                    <div className="mt-2 flex justify-between border-t border-orange-100 pt-3">
                      <span className="text-sm font-bold text-stone-600">
                        Restaurant subtotal
                      </span>
                      <span className="font-black">
                        {currency.format(order.subtotal)}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#fffaf3] p-4 sm:p-5">
                    <h4 className="font-extrabold">Update order status</h4>
                    <p className="mt-1 text-sm leading-5 text-stone-600">
                      Available actions follow this order’s current status and
                      fulfillment method.
                    </p>

                    {nextStatuses.length ? (
                      <div className="mt-4 grid gap-2">
                        {nextStatuses.map((nextStatus) => (
                          <button
                            key={nextStatus}
                            type="button"
                            onClick={() => updateStatus(order, nextStatus)}
                            disabled={isPending || pendingOrderId !== null}
                            className={`rounded-full px-4 py-2.5 text-sm font-extrabold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                              nextStatus === "Cancelled"
                                ? "border border-red-200 bg-white text-red-700 hover:bg-red-50"
                                : "bg-orange-500 text-white hover:bg-orange-600"
                            }`}
                          >
                            {pendingOrderId === order.id
                              ? "Updating…"
                              : `Mark ${nextStatus}`}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-4 rounded-xl border border-stone-200 bg-white p-3 text-sm text-stone-600">
                        This order is {order.status.toLowerCase()}; no further
                        status changes are available.
                      </p>
                    )}

                    {order.status === "Completed" &&
                      order.fulfillment === "delivery" &&
                      order.paymentMethod === "cash_on_delivery" &&
                      !order.paymentReceivedAt && (
                        <button
                          type="button"
                          onClick={() => recordCodPayment(order)}
                          disabled={isPending || pendingOrderId !== null}
                          className="mt-4 w-full rounded-full border border-green-300 bg-green-50 px-4 py-2.5 text-sm font-extrabold text-green-900 transition hover:bg-green-100 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {pendingOrderId === order.id
                            ? "Recording payment…"
                            : "Record COD payment"}
                        </button>
                      )}

                    {feedbackForOrder && (
                      <p
                        role={feedbackForOrder.kind === "error" ? "alert" : "status"}
                        className={`mt-4 rounded-xl p-3 text-sm leading-5 ${
                          feedbackForOrder.kind === "error"
                            ? "border border-red-200 bg-red-50 text-red-800"
                            : "border border-green-200 bg-green-50 text-green-800"
                        }`}
                      >
                        {feedbackForOrder.message}
                      </p>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
