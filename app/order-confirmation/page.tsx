"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ORDER_STORAGE_KEY,
  parseStoredOrder,
  type OrderRecord,
} from "@/lib/order-storage";

const currency = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
});

export default function OrderConfirmationPage() {
  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      try {
        setOrder(
          parseStoredOrder(window.localStorage.getItem(ORDER_STORAGE_KEY))
        );
      } catch (error) {
        console.error("Unable to load the local FoodieGo order confirmation.", error);
        setLoadError(
          "We couldn't read the saved confirmation from this browser. It may have been cleared."
        );
      } finally {
        setLoaded(true);
      }
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, []);

  return (
    <main className="min-h-screen bg-[#fffaf3] px-5 py-10 text-[#29251f] sm:px-8 sm:py-14">
      <div className="mx-auto max-w-2xl">
        <Link href="/" className="text-2xl font-black tracking-tight">
          Foodie<span className="text-orange-500">Go.</span>
        </Link>

        {!loaded ? (
          <div className="mt-10 rounded-3xl border border-orange-100 bg-white p-8 text-stone-600 shadow-sm">
            Loading your confirmation…
          </div>
        ) : loadError ? (
          <section role="alert" className="mt-10 rounded-3xl border border-red-200 bg-white p-8 shadow-sm">
            <h1 className="text-2xl font-black">Confirmation unavailable</h1>
            <p className="mt-3 leading-6 text-stone-600">{loadError}</p>
            <Link
              href="/"
              className="mt-6 inline-flex rounded-full bg-orange-500 px-6 py-3 font-bold text-white transition hover:bg-orange-600"
            >
              Return to FoodieGo
            </Link>
          </section>
        ) : !order ? (
          <section className="mt-10 rounded-3xl border border-orange-100 bg-white p-8 shadow-sm sm:p-10">
            <p aria-hidden="true" className="text-5xl">🧾</p>
            <h1 className="mt-4 text-2xl font-black">No recent order confirmation</h1>
            <p className="mt-3 leading-6 text-stone-600">
              This browser doesn’t have a locally saved confirmation. Start from the menu to create one.
            </p>
            <Link
              href="/#menu"
              className="mt-6 inline-flex rounded-full bg-orange-500 px-6 py-3 font-bold text-white transition hover:bg-orange-600"
            >
              Browse the menu
            </Link>
          </section>
        ) : (
          <section className="mt-10 overflow-hidden rounded-3xl border border-orange-100 bg-white shadow-sm">
            <div className="bg-[#ffead5] px-6 py-8 text-center sm:px-10 sm:py-10">
              <p aria-hidden="true" className="text-5xl">🎉</p>
              <p className="mt-4 text-xs font-bold uppercase tracking-[0.18em] text-orange-700">
                Confirmation created on this device
              </p>
              <h1 className="mt-2 text-3xl font-black tracking-tight">
                Thank you, {order.customer.fullName}!
              </h1>
              <p className="mt-3 text-sm leading-6 text-stone-600">
                Your order details have been saved in this browser. This is not a restaurant submission or a live order.
              </p>
              <div className="mx-auto mt-6 w-fit rounded-2xl border border-orange-200 bg-white/80 px-5 py-3">
                <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
                  Order reference
                </p>
                <p className="mt-1 font-mono text-lg font-black text-orange-700">
                  {order.reference}
                </p>
              </div>
              <p className="mt-4 text-sm font-bold text-stone-600">
                Status: <span className="text-amber-800">{order.status}</span>
              </p>
            </div>

            <div className="space-y-7 p-6 sm:p-10">
              <div className="grid gap-4 rounded-2xl bg-[#fffaf3] p-4 text-sm sm:grid-cols-2">
                <div>
                  <p className="font-bold text-stone-500">Fulfillment</p>
                  <p className="mt-1 font-extrabold capitalize">{order.fulfillment}</p>
                </div>
                <div>
                  <p className="font-bold text-stone-500">Contact</p>
                  <p className="mt-1 font-semibold">{order.customer.phone}</p>
                  <p className="text-stone-600">{order.customer.email}</p>
                </div>
                {order.deliveryAddress && (
                  <div className="sm:col-span-2">
                    <p className="font-bold text-stone-500">Delivery address</p>
                    <p className="mt-1 font-semibold">
                      {order.deliveryAddress.street}, {order.deliveryAddress.city} {order.deliveryAddress.postalCode}
                    </p>
                  </div>
                )}
                <div className="sm:col-span-2">
                  <p className="font-bold text-stone-500">Created</p>
                  <p className="mt-1 font-semibold">
                    {new Date(order.placedAt).toLocaleString()}
                  </p>
                </div>
              </div>

              <div>
                <h2 className="text-lg font-black">Order summary</h2>
                <div className="mt-4 space-y-4">
                  {order.items.map((item) => (
                    <div key={item.id} className="flex items-center gap-3">
                      <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#fff0df] text-2xl">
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
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-3 border-t border-orange-100 pt-5 text-sm">
                <div className="flex justify-between text-stone-600">
                  <span>Subtotal</span><span>{currency.format(order.subtotal)}</span>
                </div>
                <div className="flex justify-between text-stone-600">
                  <span>{order.fulfillment === "delivery" ? "Delivery fee" : "Pickup fee"}</span>
                  <span>{currency.format(order.deliveryFee)}</span>
                </div>
                <div className="flex justify-between border-t border-orange-100 pt-4 text-lg font-black">
                  <span>Total</span><span className="text-orange-600">{currency.format(order.total)}</span>
                </div>
              </div>

              <Link
                href="/orders"
                className="flex w-full justify-center rounded-full border border-orange-200 px-6 py-3 font-bold text-orange-700 transition hover:bg-orange-50"
              >
                View order history
              </Link>
              <Link
                href="/#menu"
                className="flex w-full justify-center rounded-full bg-orange-500 px-6 py-4 font-bold text-white transition hover:bg-orange-600"
              >
                Continue browsing
              </Link>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
