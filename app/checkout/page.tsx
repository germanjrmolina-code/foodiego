"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useRef, useState } from "react";
import {
  CART_STORAGE_KEY,
  parseStoredCart,
  type Cart,
  type FulfillmentMethod,
} from "@/lib/order-storage";
import { fetchAvailableProductsByIds } from "@/lib/supabase/customer-menu";
import { createClient } from "@/lib/supabase/client";
import { formatPhp } from "@/lib/currency";

type CheckoutFields = {
  fullName: string;
  phone: string;
  email: string;
  street: string;
  city: string;
  postalCode: string;
};

type CheckoutField = keyof CheckoutFields;

const initialFields: CheckoutFields = {
  fullName: "",
  phone: "",
  email: "",
  street: "",
  city: "",
  postalCode: "",
};

const CHECKOUT_ATTEMPT_STORAGE_KEY = "foodiego-checkout-attempt";

type CheckoutPayload = {
  idempotencyKey: string;
  fulfillment: FulfillmentMethod;
  paymentMethod: "cash_on_delivery" | "cash_on_pickup";
  customer: {
    full_name: string;
    phone: string;
    email: string;
  };
  deliveryAddress: {
    street: string;
    city: string;
    postal_code: string;
  } | null;
  items: Array<{
    product_id: string;
    quantity: number;
  }>;
};

type CheckoutAttempt = {
  signature: string;
  idempotencyKey: string;
};

type CheckoutSuccess = {
  orderId: string;
  reference: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isCheckoutAttempt(value: unknown): value is CheckoutAttempt {
  return (
    isRecord(value) &&
    typeof value.signature === "string" &&
    typeof value.idempotencyKey === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value.idempotencyKey
    )
  );
}

function isCheckoutSuccess(value: unknown): value is CheckoutSuccess {
  return (
    isRecord(value) &&
    typeof value.orderId === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value.orderId
    ) &&
    typeof value.reference === "string" &&
    value.reference.length > 0
  );
}

export default function CheckoutPage() {
  const requestInFlight = useRef(false);
  const [cart, setCart] = useState<Cart>({});
  const [cartLoaded, setCartLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [availableProducts, setAvailableProducts] = useState<
    Awaited<ReturnType<typeof fetchAvailableProductsByIds>>
  >([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsLoaded, setProductsLoaded] = useState(false);
  const [productsError, setProductsError] = useState("");
  const [cartUpdateError, setCartUpdateError] = useState("");
  const [fields, setFields] = useState(initialFields);
  const [fulfillment, setFulfillment] = useState<FulfillmentMethod>("delivery");
  const paymentMethod: CheckoutPayload["paymentMethod"] =
    fulfillment === "delivery" ? "cash_on_delivery" : "cash_on_pickup";
  const [errors, setErrors] = useState<Partial<Record<CheckoutField, string>>>({});
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [authChecking, setAuthChecking] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authError, setAuthError] = useState("");
  const [orderSuccess, setOrderSuccess] = useState<CheckoutSuccess | null>(null);
  const [cartClearError, setCartClearError] = useState("");

  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};

    void Promise.resolve()
      .then(() => {
        const supabase = createClient();
        const {
          data: { subscription },
        } = supabase.auth.onAuthStateChange((_event, session) => {
          if (active) {
            setIsAuthenticated(Boolean(session));
            setAuthChecking(false);
          }
        });
        unsubscribe = () => subscription.unsubscribe();

        return supabase.auth.getSession().then(({ data, error }) => {
          if (!active) {
            return;
          }
          if (error) {
            console.error("Unable to check the FoodieGo checkout session.", error);
            setAuthError("We couldn't check your sign-in. Please sign in again.");
          }
          setIsAuthenticated(Boolean(data.session));
          setAuthChecking(false);
          if (data.session) {
            void supabase
              .from("profiles")
              .select("full_name, phone")
              .eq("id", data.session.user.id)
              .maybeSingle()
              .then(({ data: profile, error: profileError }) => {
                if (!active) return;
                if (profileError) {
                  console.error("Unable to load the profile for checkout.", profileError);
                  setAuthError("Your saved profile could not be loaded. You can enter it manually.");
                  return;
                }
                setFields((current) => ({
                  ...current,
                  fullName: profile?.full_name?.trim() || current.fullName,
                  phone: profile?.phone?.trim() || current.phone,
                  email: data.session?.user.email?.trim() || current.email,
                }));
              });
          }
        });
      })
      .catch((error: unknown) => {
        console.error("Unable to initialize checkout authentication.", error);
        if (active) {
          setAuthError("Authentication is unavailable. Please try again later.");
          setAuthChecking(false);
        }
      });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    let active = true;
    const timeoutId = window.setTimeout(() => {
      async function loadCheckoutCart() {
        let savedCart: Cart;

        try {
          savedCart = parseStoredCart(
            window.localStorage.getItem(CART_STORAGE_KEY)
          );
        } catch (error) {
          console.error("Unable to read the FoodieGo checkout cart.", error);
          if (active) {
            setLoadError(
              "We couldn't read your saved cart. Your saved data has not been changed."
            );
            setCartLoaded(true);
            setProductsLoading(false);
          }
          return;
        }

        if (!active) {
          return;
        }
        setCart(savedCart);
        setCartLoaded(true);

        const productIds = Object.keys(savedCart).filter((id) =>
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
        );
        try {
          const products = await fetchAvailableProductsByIds(productIds);
          if (active) {
            setAvailableProducts(products);
            setProductsLoaded(true);
          }
        } catch (error) {
          console.error("Unable to refresh FoodieGo checkout products.", error);
          if (active) {
            setProductsError(
              error instanceof Error
                ? error.message
                : "We couldn't refresh your menu items. Please try again."
            );
          }
        } finally {
          if (active) {
            setProductsLoading(false);
          }
        }
      }

      void loadCheckoutCart();
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(timeoutId);
    };
  }, []);

  const cartItems = availableProducts
    .filter((product) => (cart[product.id] ?? 0) > 0)
    .map((product) => ({
      ...product,
      emoji: "🍽️",
      quantity: cart[product.id],
    }));
  const availableProductIds = new Set(availableProducts.map((product) => product.id));
  const staleCartItems = productsLoaded
    ? Object.keys(cart).filter((id) => !availableProductIds.has(id))
    : [];
  const staleCartCount = staleCartItems.reduce(
    (sum, id) => sum + cart[id],
    0
  );
  const itemCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = cartItems.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );
  const deliveryFee = fulfillment === "delivery" && itemCount > 0 ? 49 : 0;
  const total = subtotal + deliveryFee;

  function updateField(field: CheckoutField, value: string) {
    setFields((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function validateFields() {
    const nextErrors: Partial<Record<CheckoutField, string>> = {};
    if (!fields.fullName.trim()) {
      nextErrors.fullName = "Enter the name for this order.";
    }

    const phone = fields.phone.trim();
    if (!phone) {
      nextErrors.phone = "Enter a phone number so the restaurant can contact you.";
    } else if (!/^[+\d][\d\s()-]{6,19}$/.test(phone)) {
      nextErrors.phone = "Enter a valid phone number.";
    }

    const email = fields.email.trim();
    if (!email) {
      nextErrors.email = "Enter your email address.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      nextErrors.email = "Enter a valid email address.";
    }

    if (fulfillment === "delivery") {
      if (!fields.street.trim()) {
        nextErrors.street = "Enter your street address.";
      }
      if (!fields.city.trim()) {
        nextErrors.city = "Enter your city or municipality.";
      }
      if (!fields.postalCode.trim()) {
        nextErrors.postalCode = "Enter your postal code.";
      }
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function placeOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError("");

    if (requestInFlight.current || orderSuccess) {
      return;
    }

    if (!isAuthenticated) {
      setSubmitError("Sign in before placing your order. Your cart will be kept.");
      return;
    }

    if (cartItems.length === 0) {
      setSubmitError("Your cart is empty. Add menu items before placing an order.");
      return;
    }

    if (staleCartItems.length > 0) {
      setSubmitError(
        "Remove unavailable or older saved items before continuing to checkout."
      );
      return;
    }

    if (!validateFields()) {
      return;
    }

    const requestDetails = {
      fulfillment,
      paymentMethod,
      customer: {
        full_name: fields.fullName.trim(),
        phone: fields.phone.trim(),
        email: fields.email.trim(),
      },
      deliveryAddress:
        fulfillment === "delivery"
          ? {
              street: fields.street.trim(),
              city: fields.city.trim(),
              postal_code: fields.postalCode.trim(),
            }
          : null,
      items: cartItems.map(({ id, quantity }) => ({
        product_id: id,
        quantity,
      })),
    };

    const signature = JSON.stringify(requestDetails);
    let idempotencyKey: string;
    try {
      const savedAttempt = window.localStorage.getItem(
        CHECKOUT_ATTEMPT_STORAGE_KEY
      );
      if (savedAttempt) {
        let parsedAttempt: unknown;
        try {
          parsedAttempt = JSON.parse(savedAttempt);
        } catch {
          throw new Error(
            "A saved checkout retry key is unreadable. Clear the FoodieGo checkout attempt from browser storage before submitting again."
          );
        }
        if (!isCheckoutAttempt(parsedAttempt)) {
          throw new Error(
            "A saved checkout retry key is invalid. Clear the FoodieGo checkout attempt from browser storage before submitting again."
          );
        }
        idempotencyKey =
          parsedAttempt.signature === signature
            ? parsedAttempt.idempotencyKey
            : crypto.randomUUID();
      } else {
        idempotencyKey = crypto.randomUUID();
      }

      window.localStorage.setItem(
        CHECKOUT_ATTEMPT_STORAGE_KEY,
        JSON.stringify({ signature, idempotencyKey })
      );
    } catch (error) {
      console.error("Unable to persist the FoodieGo checkout retry key.", error);
      setSubmitError(
        error instanceof Error
          ? error.message
          : "We couldn't prepare a safe checkout retry. Please check browser storage and try again."
      );
      return;
    }

    const payload: CheckoutPayload = { ...requestDetails, idempotencyKey };
    requestInFlight.current = true;
    setSubmitting(true);
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      let responseBody: unknown;
      try {
        responseBody = await response.json();
      } catch {
        throw new Error("The order service returned an unreadable response. Retry safely.");
      }

      if (!response.ok) {
        const message =
          responseBody !== null &&
          typeof responseBody === "object" &&
          "error" in responseBody &&
          typeof responseBody.error === "string"
            ? responseBody.error
            : "We couldn't place your order. Please try again.";
        if (response.status === 401) {
          setIsAuthenticated(false);
          setSubmitError("Your session has expired. Sign in again to continue; your cart is preserved.");
        } else {
          setSubmitError(message);
        }
        return;
      }

      if (!isCheckoutSuccess(responseBody)) {
        throw new Error(
          "The order service didn't confirm the order reference. Retry safely."
        );
      }

      setOrderSuccess(responseBody);
      try {
        window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({}));
        setCart({});
      } catch (error) {
        console.error("Unable to clear the saved cart after order creation.", error);
        setCartClearError(
          "Your order was saved, but this browser couldn't clear the saved cart. Do not submit the same order again."
        );
      }
      try {
        window.localStorage.removeItem(CHECKOUT_ATTEMPT_STORAGE_KEY);
      } catch (error) {
        console.error("Unable to clear the completed checkout retry key.", error);
      }
    } catch (error) {
      console.error("Unable to submit the FoodieGo order.", error);
      setSubmitError(
        error instanceof Error
          ? error.message
          : "We couldn't place your order. Your cart is preserved; retrying will safely reuse the same attempt."
      );
    } finally {
      requestInFlight.current = false;
      setSubmitting(false);
    }
  }

  function removeUnavailableItems() {
    const updatedCart = { ...cart };
    staleCartItems.forEach((id) => delete updatedCart[id]);
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(updatedCart));
      setCart(updatedCart);
      setCartUpdateError("");
    } catch (error) {
      console.error("Unable to update unavailable FoodieGo cart items.", error);
      setCartUpdateError(
        "We couldn't update your saved cart. No saved items were removed."
      );
    }
  }

  function fieldClass(hasError: boolean) {
    return `mt-2 w-full rounded-xl border bg-white px-4 py-3 text-sm text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-orange-400 focus:ring-4 focus:ring-orange-100 ${
      hasError ? "border-red-400" : "border-orange-100"
    }`;
  }

  return (
    <main className="min-h-screen bg-[#fffaf3] text-[#29251f]">
      <header className="border-b border-orange-100/80 bg-[#fffaf3]/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4 sm:px-8 lg:px-12">
          <Link href="/" className="text-2xl font-black tracking-tight">
            Foodie<span className="text-orange-500">Go.</span>
          </Link>
          <Link
            href="/#menu"
            className="text-sm font-bold text-stone-600 transition hover:text-orange-600"
          >
            ← Back to menu
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8 sm:py-14 lg:px-12">
        <div className="mb-8">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-orange-600">
            Almost there
          </p>
          <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">
            Checkout
          </h1>
          <p className="mt-2 text-sm leading-6 text-stone-600 sm:text-base">
            Add your contact details and choose how you’d like to receive your order.
          </p>
        </div>

        {!cartLoaded ? (
          <div className="rounded-3xl border border-orange-100 bg-white p-8 text-stone-600 shadow-sm">
            Loading your saved cart…
          </div>
        ) : loadError ? (
          <div role="alert" className="rounded-3xl border border-red-200 bg-white p-8 shadow-sm">
            <h2 className="text-lg font-extrabold">Cart unavailable</h2>
            <p className="mt-2 text-sm leading-6 text-stone-600">{loadError}</p>
            <Link
              href="/#menu"
              className="mt-5 inline-flex rounded-full bg-orange-500 px-5 py-3 text-sm font-bold text-white transition hover:bg-orange-600"
            >
              Return to menu
            </Link>
          </div>
        ) : productsLoading ? (
          <div
            role="status"
            className="rounded-3xl border border-orange-100 bg-white p-8 text-stone-600 shadow-sm"
          >
            Checking saved items against the current menu…
          </div>
        ) : productsError ? (
          <div role="alert" className="rounded-3xl border border-red-200 bg-white p-8 shadow-sm">
            <h2 className="text-lg font-extrabold">Menu items unavailable</h2>
            <p className="mt-2 text-sm leading-6 text-stone-600">{productsError}</p>
            <Link
              href="/#menu"
              className="mt-5 inline-flex rounded-full bg-orange-500 px-5 py-3 text-sm font-bold text-white transition hover:bg-orange-600"
            >
              Return to menu
            </Link>
          </div>
        ) : orderSuccess ? (
          <section className="overflow-hidden rounded-3xl border border-orange-100 bg-white shadow-sm">
            <div className="bg-[#ffead5] px-6 py-8 text-center sm:px-10 sm:py-10">
              <p aria-hidden="true" className="text-5xl">🎉</p>
              <p className="mt-4 text-xs font-bold uppercase tracking-[0.18em] text-orange-700">
                Order submitted
              </p>
              <h2 className="mt-2 text-3xl font-black tracking-tight">
                Your order was saved
              </h2>
              <p className="mt-3 text-sm leading-6 text-stone-600">
                Supabase confirmed your order. Keep this reference for your records.
              </p>
              <div className="mx-auto mt-6 w-fit rounded-2xl border border-orange-200 bg-white/80 px-5 py-3">
                <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
                  Order reference
                </p>
                <p className="mt-1 break-all font-mono text-lg font-black text-orange-700">
                  {orderSuccess.reference}
                </p>
              </div>
            </div>
            <div className="space-y-4 p-6 sm:p-8">
              <dl className="grid gap-3 rounded-2xl bg-[#fffaf3] p-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="font-bold text-stone-500">Fulfillment</dt>
                  <dd className="mt-1 font-extrabold capitalize">{fulfillment}</dd>
                </div>
                <div>
                  <dt className="font-bold text-stone-500">Payment method</dt>
                  <dd className="mt-1 font-extrabold">
                    {paymentMethod === "cash_on_delivery"
                      ? "Cash on Delivery"
                      : "Cash on Pickup"}
                  </dd>
                </div>
              </dl>
              {cartClearError && (
                <p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm leading-6 text-amber-900">
                  {cartClearError}
                </p>
              )}
              <p className="text-sm leading-6 text-stone-600">
                Your order is saved to your FoodieGo account. Follow each restaurant’s progress from its order details.
              </p>
              <Link
                href={`/orders/${encodeURIComponent(orderSuccess.reference)}`}
                className="flex w-full justify-center rounded-full bg-orange-500 px-6 py-4 font-bold text-white transition hover:bg-orange-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700"
              >
                Track Your Order
              </Link>
              <Link
                href="/#menu"
                className="flex w-full justify-center rounded-full border border-orange-200 bg-white px-6 py-4 font-bold text-orange-800 transition hover:bg-orange-50"
              >
                Continue browsing
              </Link>
            </div>
          </section>
        ) : cartItems.length === 0 && staleCartItems.length > 0 ? (
          <div className="rounded-3xl border border-amber-200 bg-amber-50 p-8 shadow-sm">
            <h2 className="text-lg font-extrabold text-amber-950">
              Saved items need attention
            </h2>
            <p className="mt-2 text-sm leading-6 text-amber-900">
              {staleCartCount} item(s) in this older cart are not available in the current menu. They have not been deleted.
            </p>
            {cartUpdateError && (
              <p role="alert" className="mt-3 text-sm text-red-700">{cartUpdateError}</p>
            )}
            <button
              type="button"
              onClick={removeUnavailableItems}
              className="mt-5 rounded-full bg-orange-500 px-5 py-3 text-sm font-bold text-white transition hover:bg-orange-600"
            >
              Remove unavailable items
            </button>
          </div>
        ) : cartItems.length === 0 ? (
          <div className="rounded-3xl border border-orange-100 bg-white p-8 text-center shadow-sm sm:p-12">
            <p aria-hidden="true" className="text-5xl">🛍️</p>
            <h2 className="mt-4 text-xl font-extrabold">Your cart is empty</h2>
            <p className="mt-2 text-sm text-stone-500">
              Add something delicious before checking out.
            </p>
            <Link
              href="/#menu"
              className="mt-6 inline-flex rounded-full bg-orange-500 px-6 py-3 font-bold text-white transition hover:bg-orange-600"
            >
              Explore the menu
            </Link>
          </div>
        ) : authChecking ? (
          <div role="status" className="rounded-3xl border border-orange-100 bg-white p-8 text-stone-600 shadow-sm">
            Checking your sign-in…
          </div>
        ) : !isAuthenticated ? (
          <section className="rounded-3xl border border-orange-100 bg-white p-8 shadow-sm sm:p-10">
            <p aria-hidden="true" className="text-5xl">🔐</p>
            <h2 className="mt-4 text-2xl font-black">Sign in to place your order</h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-stone-600">
              Your cart is saved in this browser. Sign in or create an account to continue checkout.
            </p>
            {authError && (
              <p role="alert" className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                {authError}
              </p>
            )}
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="/login"
                className="rounded-full bg-orange-500 px-6 py-3 font-bold text-white transition hover:bg-orange-600"
              >
                Login
              </Link>
              <Link
                href="/register"
                className="rounded-full border border-orange-200 px-6 py-3 font-bold text-orange-700 transition hover:bg-orange-50"
              >
                Register
              </Link>
            </div>
          </section>
        ) : (
          <form onSubmit={placeOrder} noValidate>
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-8">
              <div className="space-y-6">
                {staleCartItems.length > 0 && (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950">
                    <p>
                      {staleCartCount} saved item(s) are unavailable or from an older menu. Remove them to continue. They have not been deleted.
                    </p>
                    {cartUpdateError && (
                      <p role="alert" className="mt-2 text-red-700">{cartUpdateError}</p>
                    )}
                    <button
                      type="button"
                      onClick={removeUnavailableItems}
                      className="mt-2 font-bold underline"
                    >
                      Remove unavailable items
                    </button>
                  </div>
                )}
                <section className="rounded-3xl border border-orange-100/80 bg-white p-5 shadow-sm sm:p-7">
                  <h2 className="text-xl font-black tracking-tight">Contact information</h2>
                  <p className="mt-1 text-sm text-stone-500">
                    These contact details are sent with your authenticated database order.
                  </p>

                  <div className="mt-6 grid gap-5 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <label htmlFor="fullName" className="text-sm font-bold">Full name</label>
                      <input
                        id="fullName"
                        autoComplete="name"
                        value={fields.fullName}
                        onChange={(event) => updateField("fullName", event.target.value)}
                        aria-invalid={Boolean(errors.fullName)}
                        aria-describedby={errors.fullName ? "fullName-error" : undefined}
                        className={fieldClass(Boolean(errors.fullName))}
                        placeholder="e.g. Alex Santos"
                      />
                      {errors.fullName && <p id="fullName-error" className="mt-1.5 text-sm text-red-600">{errors.fullName}</p>}
                    </div>
                    <div>
                      <label htmlFor="phone" className="text-sm font-bold">Phone number</label>
                      <input
                        id="phone"
                        type="tel"
                        autoComplete="tel"
                        value={fields.phone}
                        onChange={(event) => updateField("phone", event.target.value)}
                        aria-invalid={Boolean(errors.phone)}
                        aria-describedby={errors.phone ? "phone-error" : undefined}
                        className={fieldClass(Boolean(errors.phone))}
                        placeholder="+63 912 345 6789"
                      />
                      {errors.phone && <p id="phone-error" className="mt-1.5 text-sm text-red-600">{errors.phone}</p>}
                    </div>
                    <div>
                      <label htmlFor="email" className="text-sm font-bold">Email address</label>
                      <input
                        id="email"
                        type="email"
                        autoComplete="email"
                        value={fields.email}
                        onChange={(event) => updateField("email", event.target.value)}
                        aria-invalid={Boolean(errors.email)}
                        aria-describedby={errors.email ? "email-error" : undefined}
                        className={fieldClass(Boolean(errors.email))}
                        placeholder="you@example.com"
                      />
                      {errors.email && <p id="email-error" className="mt-1.5 text-sm text-red-600">{errors.email}</p>}
                    </div>
                  </div>
                </section>

                <section className="rounded-3xl border border-orange-100/80 bg-white p-5 shadow-sm sm:p-7">
                  <h2 className="text-xl font-black tracking-tight">How would you like your order?</h2>
                  <div className="mt-5 grid gap-3 sm:grid-cols-2">
                    {(["delivery", "pickup"] as const).map((method) => (
                      <label
                        key={method}
                        className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition ${
                          fulfillment === method
                            ? "border-orange-400 bg-orange-50 ring-2 ring-orange-100"
                            : "border-stone-200 hover:border-orange-200"
                        }`}
                      >
                        <input
                          type="radio"
                          name="fulfillment"
                          value={method}
                          checked={fulfillment === method}
                          onChange={() => setFulfillment(method)}
                          className="mt-1 accent-orange-500"
                        />
                        <span>
                          <span className="block font-bold capitalize">{method}</span>
                          <span className="mt-1 block text-xs leading-5 text-stone-500">
                            {method === "delivery"
                              ? "Have your order brought to your address."
                              : "Pick up your order yourself. No delivery fee."}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>

                  <div className="mt-6 border-t border-orange-100 pt-5">
                    <h3 className="font-extrabold">Payment method</h3>
                    <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-2xl border border-orange-400 bg-orange-50 p-4 ring-2 ring-orange-100">
                      <input
                        type="radio"
                        name="paymentMethod"
                        value={paymentMethod}
                        checked
                        readOnly
                        className="mt-1 accent-orange-500"
                      />
                      <span>
                        <span className="block font-bold">
                          {paymentMethod === "cash_on_delivery"
                            ? "Cash on Delivery"
                            : "Cash on Pickup"}
                        </span>
                        <span className="mt-1 block text-xs leading-5 text-stone-500">
                          Pay in cash when you receive your order. FoodieGo does
                          not collect online payments.
                        </span>
                      </span>
                    </label>
                  </div>

                  {fulfillment === "delivery" && (
                    <div className="mt-6 border-t border-orange-100 pt-6">
                      <h3 className="font-extrabold">Delivery address</h3>
                      <div className="mt-4 grid gap-5 sm:grid-cols-2">
                        <div className="sm:col-span-2">
                          <label htmlFor="street" className="text-sm font-bold">Street address</label>
                          <input
                            id="street"
                            autoComplete="street-address"
                            value={fields.street}
                            onChange={(event) => updateField("street", event.target.value)}
                            aria-invalid={Boolean(errors.street)}
                            aria-describedby={errors.street ? "street-error" : undefined}
                            className={fieldClass(Boolean(errors.street))}
                            placeholder="House number, street, building"
                          />
                          {errors.street && <p id="street-error" className="mt-1.5 text-sm text-red-600">{errors.street}</p>}
                        </div>
                        <div>
                          <label htmlFor="city" className="text-sm font-bold">City / municipality</label>
                          <input
                            id="city"
                            autoComplete="address-level2"
                            value={fields.city}
                            onChange={(event) => updateField("city", event.target.value)}
                            aria-invalid={Boolean(errors.city)}
                            aria-describedby={errors.city ? "city-error" : undefined}
                            className={fieldClass(Boolean(errors.city))}
                            placeholder="Your city"
                          />
                          {errors.city && <p id="city-error" className="mt-1.5 text-sm text-red-600">{errors.city}</p>}
                        </div>
                        <div>
                          <label htmlFor="postalCode" className="text-sm font-bold">Postal code</label>
                          <input
                            id="postalCode"
                            autoComplete="postal-code"
                            value={fields.postalCode}
                            onChange={(event) => updateField("postalCode", event.target.value)}
                            aria-invalid={Boolean(errors.postalCode)}
                            aria-describedby={errors.postalCode ? "postalCode-error" : undefined}
                            className={fieldClass(Boolean(errors.postalCode))}
                            placeholder="e.g. 1000"
                          />
                          {errors.postalCode && <p id="postalCode-error" className="mt-1.5 text-sm text-red-600">{errors.postalCode}</p>}
                        </div>
                      </div>
                    </div>
                  )}
                </section>
              </div>

              <aside className="rounded-3xl border border-orange-100/80 bg-white p-5 shadow-sm sm:p-7 lg:sticky lg:top-6">
                <h2 className="text-xl font-black tracking-tight">Order summary</h2>
                <p className="mt-1 text-sm text-stone-500">
                  {itemCount} {itemCount === 1 ? "item" : "items"}
                </p>

                <div className="mt-5 max-h-72 space-y-4 overflow-y-auto border-b border-orange-100 pb-5">
                  {cartItems.map((item) => (
                    <div key={item.id} className="flex items-start gap-3">
                      <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#fff0df] text-2xl">
                        {item.emoji}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-bold leading-5">{item.name}</p>
                        <p className="mt-1 text-xs text-stone-500">
                          {item.quantity} × {formatPhp(item.price)}
                        </p>
                      </div>
                      <p className="shrink-0 text-sm font-extrabold">
                        {formatPhp(item.quantity * item.price)}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="mt-5 space-y-3 text-sm">
                  <div className="flex justify-between text-stone-600">
                    <span>Subtotal</span><span>{formatPhp(subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-stone-600">
                    <span>{fulfillment === "delivery" ? "Delivery fee" : "Pickup fee"}</span>
                    <span>{formatPhp(deliveryFee)}</span>
                  </div>
                  <div className="flex justify-between border-t border-orange-100 pt-4 text-lg font-black">
                    <span>Total</span><span className="text-orange-600">{formatPhp(total)}</span>
                  </div>
                </div>

                {submitError && (
                  <div role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-sm leading-5 text-red-700">
                    <p>{submitError}</p>
                    {!isAuthenticated && (
                      <p className="mt-2">
                        <Link className="font-bold underline" href="/login">Login</Link>
                        {" or "}
                        <Link className="font-bold underline" href="/register">Register</Link>
                      </p>
                    )}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={cartItems.length === 0 || submitting || !isAuthenticated}
                  className="mt-6 w-full rounded-full bg-orange-500 px-5 py-4 font-bold text-white shadow-md transition hover:bg-orange-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? "Submitting order…" : `Place Order · ${formatPhp(total)}`}
                </button>
                <p className="mt-3 text-center text-xs leading-5 text-stone-500">
                  Prices and availability are confirmed by the database when you submit. No payment is collected in this phase.
                </p>
              </aside>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}
