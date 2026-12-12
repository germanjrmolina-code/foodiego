
"use client";

/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import { useEffect, useState } from "react";
import AuthControls from "@/components/auth/auth-controls";
import {
  CART_STORAGE_KEY,
  parseStoredCart,
  type Cart,
} from "@/lib/order-storage";
import {
  fetchCustomerMenu,
  type CustomerMenu,
} from "@/lib/supabase/customer-menu";
import { formatPhp } from "@/lib/currency";

const emptyMenu: CustomerMenu = {
  restaurants: [],
  categories: [],
  products: [],
};

const localMenuImages: Record<string, string> = {
  "calamansi cooler": "/images/foodiego-citrus-b.jpg",
  "chicken inasal rice meal": "/images/foodiego-grilled-chicken-b.jpg",
  "chocolate shake": "/images/foodiego-chocolate-shake.jpg",
  "classic cheeseburger": "/images/foodiego-burger-hero.jpg",
  "crispy chicken burger": "/images/foodiego-chicken-burger.jpg",
  "crispy chicken rice meal": "/images/foodiego-fried-chicken.jpg",
  "double smash burger": "/images/foodiego-burger-hero.jpg",
  "french fries": "/images/foodiego-fries.jpg",
  "garden veggie pizza": "/images/foodiego-pizza.jpg",
  "garlic bread": "/images/foodiego-bread-b.jpg",
  "garlic rice": "/images/foodiego-rice-a.jpg",
  "iced tea": "/images/foodiego-iced-tea.jpg",
  "pepperoni pizza": "/images/foodiego-pizza.jpg",
};

function getMenuImageUrl(food: CustomerMenu["products"][number]) {
  if (food.imageUrl) {
    return food.imageUrl;
  }

  return localMenuImages[food.name.trim().toLocaleLowerCase()] ?? null;
}

export default function Home() {
  const [category, setCategory] = useState("All");
  const [restaurantFilter, setRestaurantFilter] = useState("All");
  const [searchTerm, setSearchTerm] = useState("");
  const [cart, setCart] = useState<Cart>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [cartLoaded, setCartLoaded] = useState(false);
  const [cartLoadError, setCartLoadError] = useState("");
  const [menu, setMenu] = useState<CustomerMenu>(emptyMenu);
  const [menuLoading, setMenuLoading] = useState(true);
  const [menuError, setMenuError] = useState("");
  const [menuRefresh, setMenuRefresh] = useState(0);

  useEffect(() => {
    let active = true;

    void fetchCustomerMenu()
      .then((data) => {
        if (active) {
          setMenu(data);
          setMenuError("");
        }
      })
      .catch((error: unknown) => {
        console.error("Unable to load the FoodieGo menu from Supabase.", error);
        if (active) {
          setMenuError(
            error instanceof Error
              ? error.message
              : "The menu could not be loaded. Please try again."
          );
        }
      })
      .finally(() => {
        if (active) {
          setMenuLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [menuRefresh]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      try {
        const savedCart = window.localStorage.getItem(CART_STORAGE_KEY);
        setCart(parseStoredCart(savedCart));
      } catch (error) {
        console.error("Unable to restore the FoodieGo cart from localStorage.", error);
        setCartLoadError(
          "Your saved cart could not be read. Its data has been left unchanged."
        );
      } finally {
        setCartLoaded(true);
      }
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, []);

  useEffect(() => {
    if (!cartLoaded) {
      return;
    }

    if (cartLoadError) {
      return;
    }

    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch (error) {
      console.error("Unable to save the FoodieGo cart to localStorage.", error);
    }
  }, [cart, cartLoaded, cartLoadError]);

  const normalizedSearch = searchTerm.trim().toLocaleLowerCase();
  const availableCategories = menu.categories.filter(
    (item) =>
      restaurantFilter === "All" || item.restaurant_id === restaurantFilter
  );
  const categoryFilters = [
    "All",
    ...new Set(availableCategories.map((item) => item.name)),
  ];
  const filteredFoods = menu.products.filter((food) => {
    const matchesCategory = category === "All" || food.categoryName === category;
    const matchesRestaurant =
      restaurantFilter === "All" || food.restaurant_id === restaurantFilter;
    const matchesSearch =
      !normalizedSearch ||
      `${food.name} ${food.categoryName} ${food.restaurantName} ${food.description}`
        .toLocaleLowerCase()
        .includes(normalizedSearch);

    return matchesCategory && matchesRestaurant && matchesSearch;
  });

  const menuProductIds = new Set(menu.products.map((food) => food.id));
  const cartItems = menu.products
    .filter((food) => (cart[food.id] || 0) > 0)
    .map((food) => ({
      ...food,
      quantity: cart[food.id],
    }));

  const staleCartItems =
    menuLoading || menuError
      ? []
      : Object.keys(cart).filter((id) => !menuProductIds.has(id));
  const staleCartCount = staleCartItems.reduce(
    (total, id) => total + cart[id],
    0
  );
  const cartCount = cartItems.reduce(
    (total, item) => total + item.quantity,
    0
  );

  const subtotal = cartItems.reduce(
    (total, item) => total + item.price * item.quantity,
    0
  );

  const deliveryFee = cartCount > 0 ? 49 : 0;
  const total = subtotal + deliveryFee;

  function addToCart(id: string) {
    setCart((current) => ({
      ...current,
      [id]: Math.min((current[id] || 0) + 1, 99),
    }));
  }

  function decreaseQuantity(id: string) {
    setCart((current) => {
      const updated = { ...current };

      if (updated[id] > 1) {
        updated[id] -= 1;
      } else {
        delete updated[id];
      }

      return updated;
    });
  }

  function removeFromCart(id: string) {
    setCart((current) => {
      const updated = { ...current };
      delete updated[id];
      return updated;
    });
  }

  return (
    <main className="min-h-screen bg-[#fffaf3] text-[#29251f]">
      {/* NAVIGATION */}
      <nav
        aria-label="Main navigation"
        className="site-nav sticky top-0 z-30 border-b border-orange-100/80 bg-[#fffaf3]/95 backdrop-blur"
      >
        <div className="site-nav-inner mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4 sm:px-8 lg:px-12">
          <Link href="/" className="text-2xl font-black tracking-tight">
            Foodie<span className="text-orange-500">Go.</span>
          </Link>

          <div className="order-3 flex w-full flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm font-semibold sm:order-none sm:w-auto sm:gap-8">
            <Link href="/" className="text-orange-600 transition hover:text-orange-700">
              Home
            </Link>
            <a href="#menu" className="text-stone-600 transition hover:text-orange-600">
              Menu
            </a>
            <a href="#about" className="text-stone-600 transition hover:text-orange-600">
              About
            </a>
            <Link href="/orders" className="text-stone-600 transition hover:text-orange-600">
              Orders
            </Link>
          </div>

          <div className="order-2 flex flex-wrap items-center justify-end gap-2 sm:order-none">
            <AuthControls />
            <button
              onClick={() => setCartOpen(true)}
              aria-label={`Open cart, ${cartCount} ${cartCount === 1 ? "item" : "items"}`}
              className="rounded-full bg-orange-500 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-orange-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600 sm:px-5"
            >
              🛒 Cart ({cartCount})
            </button>
          </div>
        </div>
      </nav>

      {/* HERO */}
      <section className="hero-panel mx-5 mt-6 max-w-7xl sm:mx-8 lg:mx-auto lg:mt-10">
        <div className="hero-copy flex flex-col justify-center px-6 py-10 sm:px-10 sm:py-14 lg:px-14 lg:py-16">
          <span className="hero-eyebrow mb-6 w-fit rounded-full px-4 py-2 text-[10px] font-bold uppercase sm:text-xs">
            Good food, good mood
          </span>

          <h1 className="hero-heading font-black">
            A little more
            <span> delicious.</span>
          </h1>

          <p className="hero-description mt-5 max-w-lg text-base leading-7 sm:text-lg sm:leading-8">
            Find something worth slowing down for. Explore menus from local
            restaurants and bring your next favorite meal to the table.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a
              href="#menu"
              className="rounded-full bg-orange-500 px-7 py-3.5 font-bold text-white shadow-lg shadow-orange-950/30 transition hover:-translate-y-0.5 hover:bg-orange-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
            >
              Order now <span aria-hidden="true">→</span>
            </a>
            <Link
              href="/orders"
              className="rounded-full border border-white/15 px-6 py-3.5 text-sm font-bold text-stone-200 transition hover:border-orange-400/60 hover:text-white"
            >
              Track an order
            </Link>
          </div>

          <div className="hero-details mt-10 grid max-w-lg grid-cols-3 gap-3 pt-5 text-xs sm:gap-6 sm:text-sm">
            <div>
              <p className="font-bold text-white">Explore</p>
              <p className="mt-1 leading-5">Restaurant menus</p>
            </div>
            <div>
              <p className="font-bold text-white">Order</p>
              <p className="mt-1 leading-5">Simple checkout</p>
            </div>
            <div>
              <p className="font-bold text-white">Follow</p>
              <p className="mt-1 leading-5">Order progress</p>
            </div>
          </div>
        </div>

        <div className="hero-visual">
          <img
            src="/images/foodiego-burger-hero.jpg"
            alt="A freshly prepared double cheeseburger with melted cheese and crisp vegetables"
            className="hero-image"
            fetchPriority="high"
            decoding="async"
          />
          <div className="hero-image-caption rounded-full px-4 py-2.5 text-xs font-semibold tracking-wide">
            Good things are worth a bite
          </div>
        </div>
      </section>

      {/* MENU */}
      <section id="menu" className="menu-section mx-auto max-w-7xl scroll-mt-24 px-5 py-14 sm:px-8 sm:py-16 lg:px-12 lg:py-20">
        <div className="mb-8 sm:mb-10">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-orange-600 sm:text-sm">
            Made with love
          </p>

          <h2 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">
            Explore our menu
          </h2>

          <p className="mt-2 text-stone-500">
            Find something delicious for your next meal.
          </p>
        </div>

        {menu.restaurants.length > 1 && (
          <div className="mb-5 max-w-xl">
            <label
              htmlFor="restaurant-filter"
              className="mb-2 block text-sm font-bold text-stone-700"
            >
              Browse restaurant
            </label>
            <select
              id="restaurant-filter"
              value={restaurantFilter}
              onChange={(event) => {
                setRestaurantFilter(event.target.value);
                setCategory("All");
              }}
              className="w-full rounded-xl border border-orange-100 bg-white px-4 py-3 text-sm font-semibold text-stone-800 outline-none transition focus:border-orange-400 focus:ring-4 focus:ring-orange-100"
            >
              <option value="All">All restaurants</option>
              {menu.restaurants.map((restaurant) => (
                <option key={restaurant.id} value={restaurant.id}>
                  {restaurant.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="mb-6 max-w-xl">
          <label
            htmlFor="menu-search"
            className="mb-2 block text-sm font-bold text-stone-700"
          >
            Search the menu
          </label>
          <div className="flex items-center gap-3 rounded-2xl border border-orange-100 bg-white px-4 py-3 shadow-sm transition focus-within:border-orange-300 focus-within:ring-4 focus-within:ring-orange-100">
            <span aria-hidden="true" className="text-lg">⌕</span>
            <input
              id="menu-search"
              type="search"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Try pizza, chicken, or fries"
              className="min-w-0 flex-1 bg-transparent text-sm text-stone-800 outline-none placeholder:text-stone-400"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm("")}
                className="rounded-full px-2 py-1 text-xs font-bold text-orange-700 transition hover:bg-orange-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* CATEGORY FILTERS */}
        <div className="mb-8 flex flex-wrap gap-2.5 sm:gap-3">
          {categoryFilters.map((item) => (
            <button
              key={item}
              onClick={() => setCategory(item)}
              aria-pressed={category === item}
              className={`rounded-full px-4 py-2.5 text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600 sm:px-5 ${
                category === item
                  ? "bg-orange-500 text-white shadow-md shadow-orange-200/70"
                  : "bg-white text-stone-600 hover:bg-orange-100"
              }`}
            >
              {item}
            </button>
          ))}
        </div>

        {/* FOOD CARDS */}
        {menuLoading ? (
          <div
            role="status"
            className="rounded-3xl border border-orange-100 bg-white px-6 py-12 text-center text-stone-600 shadow-sm"
          >
            Loading restaurants and menu…
          </div>
        ) : menuError ? (
          <div
            role="alert"
            className="rounded-3xl border border-red-200 bg-white px-6 py-10 text-center shadow-sm"
          >
            <h3 className="text-lg font-extrabold">Menu unavailable</h3>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-stone-600">
              {menuError}
            </p>
            <button
              type="button"
              onClick={() => {
                setMenuLoading(true);
                setMenuRefresh((current) => current + 1);
              }}
              className="mt-5 rounded-full bg-orange-500 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-orange-600"
            >
              Try again
            </button>
          </div>
        ) : filteredFoods.length > 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
            {filteredFoods.map((food) => {
              const imageUrl = getMenuImageUrl(food);
              return (
              <article
                key={food.id}
                className="rounded-3xl border border-orange-100/70 bg-white p-4 shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-lg sm:p-5"
              >
                {imageUrl && (
                  <div
                    data-product-image
                    className="h-40 overflow-hidden rounded-2xl bg-[#fff0df] sm:h-44"
                  >
                    <img
                      src={imageUrl}
                      alt={food.name}
                      className="h-full w-full object-cover"
                      loading="lazy"
                      onError={(event) => {
                        event.currentTarget.closest("[data-product-image]")?.remove();
                      }}
                    />
                  </div>
                )}

                <div className={imageUrl ? "mt-5" : "mt-0"}>
                <p className="text-xs font-bold uppercase tracking-wider text-orange-500">
                  {food.categoryName}
                </p>

                <h3 className="mt-2 text-lg font-extrabold tracking-tight sm:text-xl">
                  {food.name}
                </h3>

                <p className="mt-1 text-xs font-semibold text-stone-600">
                  {food.restaurantName}
                </p>

                <p className="mt-2 min-h-12 text-sm leading-6 text-stone-500">
                  {food.description}
                </p>

                <div className="mt-5 flex items-center justify-between">
                  <div>
                    <span className="text-xl font-black">
                      {formatPhp(food.price)}
                    </span>
                    {(cart[food.id] ?? 0) > 0 && (
                      <p className="text-xs font-semibold text-orange-500">
                        {cart[food.id]} in cart
                      </p>
                    )}
                  </div>

                  <button
                    onClick={() => addToCart(food.id)}
                    className="rounded-full bg-orange-500 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-orange-600 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
                  >
                    + Add
                  </button>
                </div>
                </div>
              </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-3xl border border-dashed border-orange-200 bg-white/70 px-6 py-12 text-center">
            <p className="text-4xl" aria-hidden="true">🍽️</p>
            <h3 className="mt-4 text-lg font-extrabold">No menu items found</h3>
            <p className="mt-2 text-sm text-stone-500">
              There are no matching items right now. Try another search or choose a different category.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchTerm("");
                setCategory("All");
                setRestaurantFilter("All");
              }}
              className="mt-5 rounded-full bg-orange-500 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-orange-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
            >
              Reset filters
            </button>
          </div>
        )}
      </section>

      {/* ABOUT */}
      <section
        id="about"
        className="scroll-mt-24 bg-[#29251f] px-5 py-12 text-center text-white sm:px-8 sm:py-14 lg:px-12"
      >
        <h2 className="text-xl font-black tracking-tight sm:text-2xl">
          Good food brings people together.
        </h2>

        <p className="mt-3 text-sm text-stone-300">
          FoodieGo — Your cravings, our priority.
        </p>

        <p className="mt-8 text-xs text-stone-400">
          © 2026 FoodieGo. All rights reserved.
        </p>
      </section>

      {/* CART OVERLAY */}
      {cartOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40"
          onClick={() => setCartOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cart-title"
            className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            {/* CART HEADER */}
            <div className="flex items-center justify-between border-b p-6">
              <div>
                <h2 id="cart-title" className="text-2xl font-black">Your Cart 🛒</h2>
                <p className="mt-1 text-sm text-stone-500">
                  {cartCount} item(s) selected
                </p>
              </div>

              <button
                onClick={() => setCartOpen(false)}
                aria-label="Close cart"
                className="rounded-full bg-stone-100 px-4 py-2 font-bold transition hover:bg-stone-200"
              >
                ✕
              </button>
            </div>

            {/* CART ITEMS */}
            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              {cartLoadError && (
                <div role="alert" className="rounded-2xl bg-red-50 p-4 text-sm text-red-800">
                  {cartLoadError}
                </div>
              )}
              {staleCartItems.length > 0 && (
                <div role="status" className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
                  <p>
                    {staleCartCount} saved item(s) are from an older menu or are no longer available. They have not been deleted.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCart((current) => {
                        const updated = { ...current };
                        staleCartItems.forEach((id) => delete updated[id]);
                        return updated;
                      });
                    }}
                    className="mt-2 font-bold underline"
                  >
                    Remove unavailable items
                  </button>
                </div>
              )}
              {cartItems.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <span className="text-7xl">🛍️</span>
                  <h3 className="mt-5 text-xl font-bold">
                    Your cart is empty
                  </h3>
                  <p className="mt-2 text-sm text-stone-500">
                    Add something delicious from our menu!
                  </p>
                  <button
                    onClick={() => setCartOpen(false)}
                    className="mt-6 rounded-full bg-orange-500 px-6 py-3 font-bold text-white hover:bg-orange-600"
                  >
                    Explore Menu
                  </button>
                </div>
              ) : (
                cartItems.map((item) => {
                  const imageUrl = getMenuImageUrl(item);
                  return (
                    <div
                      key={item.id}
                      className="flex gap-4 border-b border-stone-100 pb-5"
                    >
                      <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[#fff0df] text-4xl">
                        {imageUrl ? (
                          <img
                            src={imageUrl}
                            alt=""
                            className="h-full w-full object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <span aria-hidden="true">{item.emoji}</span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <h3 className="font-bold">{item.name}</h3>
                        <p className="mt-1 text-sm font-semibold text-orange-500">
                          {formatPhp(item.price)}
                        </p>

                        <div className="mt-3 flex items-center gap-3">
                          <button
                            onClick={() => decreaseQuantity(item.id)}
                            aria-label={`Decrease ${item.name} quantity`}
                            className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-100 font-bold hover:bg-orange-100"
                          >
                            −
                          </button>

                          <span className="min-w-4 text-center font-bold">
                            {item.quantity}
                          </span>

                          <button
                            onClick={() => addToCart(item.id)}
                            aria-label={`Increase ${item.name} quantity`}
                            className="flex h-8 w-8 items-center justify-center rounded-full bg-orange-500 font-bold text-white hover:bg-orange-600"
                          >
                            +
                          </button>

                          <button
                            onClick={() => removeFromCart(item.id)}
                            className="ml-auto text-xs font-semibold text-red-500 hover:text-red-700"
                          >
                            Remove
                          </button>
                        </div>
                      </div>

                      <p className="font-black">
                        {formatPhp(item.price * item.quantity)}
                      </p>
                    </div>
                  );
                })
              )}
            </div>

            {/* CART TOTAL */}
            {cartItems.length > 0 && (
              <div className="border-t bg-[#fffaf3] p-6">
                <div className="space-y-3 text-sm">
                  <div className="flex justify-between text-stone-600">
                    <span>Subtotal</span>
                    <span>{formatPhp(subtotal)}</span>
                  </div>

                  <div className="flex justify-between text-stone-600">
                    <span>Delivery fee</span>
                    <span>{formatPhp(deliveryFee)}</span>
                  </div>

                  <div className="flex justify-between border-t border-orange-100 pt-4 text-lg font-black">
                    <span>Total</span>
                    <span className="text-orange-500">
                      {formatPhp(total)}
                    </span>
                  </div>
                </div>

                <Link
                  href="/checkout"
                  aria-disabled={staleCartItems.length > 0 || Boolean(cartLoadError)}
                  onClick={(event) => {
                    if (staleCartItems.length > 0 || cartLoadError) {
                      event.preventDefault();
                    }
                  }}
                  className={`mt-6 block w-full rounded-full py-4 text-center font-bold text-white shadow-md transition ${
                    staleCartItems.length > 0 || cartLoadError
                      ? "cursor-not-allowed bg-stone-400"
                      : "bg-orange-500 hover:bg-orange-600"
                  }`}
                >
                  Proceed to Checkout →
                </Link>

                <p className="mt-3 text-center text-xs text-stone-400">
                  Delivery fee is currently a sample fixed rate.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
