"use client";

import { useMemo, useState } from "react";
import type { Database } from "@/lib/database.types";

export type RestaurantHistoryOrder = {
  id: string;
  reference: string;
  date: string;
  fulfillment: Database["public"]["Enums"]["fulfillment_method"];
  paymentMethod: Database["public"]["Enums"]["payment_method"] | null;
  paymentReceivedAt: string | null;
  customerName: string;
  status: Database["public"]["Enums"]["restaurant_order_status"];
  subtotal: number;
};

const currency = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });
const statuses: Array<RestaurantHistoryOrder["status"]> = [
  "Pending", "Confirmed", "Preparing", "Ready for Pickup", "Out for Delivery", "Completed", "Cancelled",
];

export default function RestaurantHistory({ orders }: { orders: RestaurantHistoryOrder[] }) {
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const visible = useMemo(() => orders.filter((order) => {
    const statusMatch = filter === "All" || order.status === filter;
    const searchMatch = `${order.reference} ${order.customerName}`.toLowerCase().includes(search.trim().toLowerCase());
    return statusMatch && searchMatch;
  }), [filter, orders, search]);

  return (
    <section className="rounded-3xl border border-orange-100 bg-white p-5 shadow-sm sm:p-7">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-bold text-stone-700">
          Search orders
          <input value={search} onChange={(event) => setSearch(event.target.value)} className="mt-2 w-full rounded-xl border border-orange-100 px-4 py-2.5 font-normal outline-none focus:border-orange-400 focus:ring-4 focus:ring-orange-100" placeholder="Reference or customer name" />
        </label>
        <label className="text-sm font-bold text-stone-700">
          Status
          <select value={filter} onChange={(event) => setFilter(event.target.value)} className="mt-2 w-full rounded-xl border border-orange-100 bg-white px-4 py-2.5 outline-none focus:border-orange-400 focus:ring-4 focus:ring-orange-100">
            <option>All</option>
            {statuses.map((status) => <option key={status}>{status}</option>)}
          </select>
        </label>
      </div>
      {!orders.length ? (
        <p className="mt-5 rounded-2xl bg-[#fffaf3] p-5 text-sm text-stone-600">No restaurant orders yet.</p>
      ) : !visible.length ? (
        <p className="mt-5 rounded-2xl bg-[#fffaf3] p-5 text-sm text-stone-600">No orders match your filters.</p>
      ) : (
        <ul className="mt-5 divide-y divide-orange-100">
          {visible.map((order) => (
            <li key={order.id} className="grid gap-3 py-4 sm:grid-cols-[1fr_auto_auto] sm:items-center">
              <div className="min-w-0">
                <p className="break-all font-mono font-bold text-orange-800">{order.reference}</p>
                <p className="mt-1 text-sm text-stone-600">
                  {order.customerName} · {order.fulfillment} ·{" "}
                  {order.paymentMethod === "cash_on_delivery"
                    ? "Cash on Delivery"
                    : order.paymentMethod === "cash_on_pickup"
                      ? "Cash on Pickup"
                      : "Payment not recorded"}{" "}
                  · {new Date(order.date).toLocaleString("en-PH", { timeZone: "Asia/Manila" })}
                </p>
                <p className="mt-1 text-sm text-stone-600">
                  Payment status:{" "}
                  <span className="font-semibold text-stone-800">
                    {order.paymentMethod === "cash_on_delivery"
                      ? order.paymentReceivedAt
                        ? "Paid"
                        : "Unpaid"
                      : "Not tracked"}
                  </span>
                </p>
              </div>
              <span className="w-fit rounded-full bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800">{order.status}</span>
              <p className="font-black">{currency.format(order.subtotal)}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
