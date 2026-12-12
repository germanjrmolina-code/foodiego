"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ORDER_STORAGE_KEY,
  parseStoredOrders,
  type OrderRecord,
} from "@/lib/order-storage";

const currency = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
});

function formatOrderDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleString();
}

export default function LegacyOrders() {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      try {
        setOrders(
          parseStoredOrders(window.localStorage.getItem(ORDER_STORAGE_KEY)).sort(
            (first, second) =>
              new Date(second.placedAt).getTime() -
              new Date(first.placedAt).getTime()
          )
        );
      } catch (error) {
        console.error("Unable to load FoodieGo legacy order history.", error);
        setLoadError(
          "We couldn’t read older order summaries saved in this browser. The stored data has not been deleted."
        );
      } finally {
        setLoaded(true);
      }
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, []);

  return (
    <section
      aria-labelledby="legacy-orders-heading"
      className="mt-10 border-t border-orange-200 pt-8"
    >
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-stone-500">
        Kept on this device only
      </p>
      <h2
        id="legacy-orders-heading"
        className="mt-2 text-2xl font-black tracking-tight"
      >
        Older browser-only orders
      </h2>
      <p className="mt-2 text-sm leading-6 text-stone-600">
        These legacy summaries were saved in this browser. They are not database
        orders, and their statuses are not updated by restaurants.
      </p>

      {!loaded ? (
        <div
          role="status"
          className="mt-5 rounded-3xl border border-orange-100 bg-white p-6 text-stone-600 shadow-sm"
        >
          Loading browser-only orders…
        </div>
      ) : loadError ? (
        <div
          role="alert"
          className="mt-5 rounded-3xl border border-red-200 bg-white p-6 text-sm leading-6 text-red-800 shadow-sm"
        >
          {loadError}
        </div>
      ) : orders.length === 0 ? (
        <p className="mt-5 rounded-2xl border border-orange-100 bg-white p-5 text-sm text-stone-500">
          No older browser-only order summaries were found on this device.
        </p>
      ) : (
        <div className="mt-5 space-y-4">
          {orders.map((order) => {
            const quantity = order.items.reduce(
              (sum, item) => sum + item.quantity,
              0
            );

            return (
              <article
                key={order.reference}
                className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
                      Browser-only reference
                    </p>
                    <h3 className="mt-1 break-all font-mono text-lg font-black text-stone-700">
                      {order.reference}
                    </h3>
                    <p className="mt-2 text-sm text-stone-500">
                      {formatOrderDate(order.placedAt)}
                    </p>
                  </div>
                  <span className="rounded-full bg-stone-100 px-3 py-1.5 text-xs font-bold text-stone-700">
                    Legacy status: {order.status}
                  </span>
                </div>

                <div className="mt-5 grid gap-4 border-t border-stone-100 pt-4 sm:grid-cols-[1fr_auto_auto] sm:items-end">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
                      Saved items
                    </p>
                    <p className="mt-1 font-semibold">
                      {order.items
                        .map((item) => `${item.name} × ${item.quantity}`)
                        .join(", ")}
                    </p>
                    <p className="mt-1 text-sm text-stone-500">
                      {quantity} {quantity === 1 ? "item" : "items"} ·{" "}
                      {order.fulfillment}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
                      Saved total
                    </p>
                    <p className="mt-1 text-lg font-black">
                      {currency.format(order.total)}
                    </p>
                  </div>
                  <Link
                    href={`/orders/${encodeURIComponent(order.reference)}`}
                    className="inline-flex justify-center rounded-full border border-stone-300 px-5 py-2.5 text-sm font-bold text-stone-700 transition hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
                  >
                    View legacy details
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
