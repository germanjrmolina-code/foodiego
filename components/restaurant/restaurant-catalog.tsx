"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Database } from "@/lib/database.types";
import {
  removeRestaurantCategory,
  removeRestaurantProduct,
  replaceRestaurantProductImage,
  saveRestaurantCategory,
  saveRestaurantProduct,
  updateRestaurantCategory,
  updateRestaurantProduct,
} from "@/app/restaurant/catalog-actions";

type Role = Database["public"]["Enums"]["restaurant_staff_role"];
type Category = { id: string; name: string; slug: string; is_active: boolean };
type Product = {
  id: string;
  category_id: string;
  name: string;
  description: string;
  price: number;
  image_path: string | null;
  is_available: boolean;
};
type Result = { success: true } | { success: false; message: string };

export default function RestaurantCatalog({
  restaurantId,
  role,
  categories,
  products,
}: {
  restaurantId: string;
  role: Role;
  categories: Category[];
  products: Product[];
}) {
  const router = useRouter();
  const [feedback, setFeedback] = useState("");
  const [feedbackKind, setFeedbackKind] = useState<"success" | "error">("success");
  const [pending, startTransition] = useTransition();
  const canManageCategories = role === "owner" || role === "manager";

  function run(action: () => Promise<Result>) {
    setFeedback("");
    startTransition(async () => {
      try {
        const result = await action();
        setFeedbackKind(result.success ? "success" : "error");
        setFeedback(result.success ? "Changes saved." : result.message);
        if (result.success) router.refresh();
      } catch (error) {
        console.error("Restaurant catalog operation failed.", error);
        setFeedbackKind("error");
        setFeedback("The catalog change could not be completed.");
      }
    });
  }

  const input =
    "w-full rounded-xl border border-orange-100 bg-white px-3 py-2.5 text-sm outline-none focus:border-orange-400 focus:ring-4 focus:ring-orange-100";
  const button =
    "rounded-full bg-orange-500 px-4 py-2 text-xs font-bold text-white hover:bg-orange-600 disabled:opacity-60";

  return (
    <div className="space-y-6">
      {feedback && (
        <p
          role={feedbackKind === "error" ? "alert" : "status"}
          className={`rounded-xl border bg-white p-3 text-sm ${
            feedbackKind === "error"
              ? "border-red-200 text-red-800"
              : "border-green-200 text-green-800"
          }`}
        >
          {feedback}
        </p>
      )}
      <section className="grid gap-4 xl:grid-cols-2">
        {canManageCategories && (
          <form
            action={(formData) => run(() => saveRestaurantCategory(restaurantId, formData))}
            className="grid gap-3 rounded-3xl border border-orange-100 bg-white p-5 shadow-sm sm:grid-cols-2"
          >
            <h2 className="text-lg font-black sm:col-span-2">Add category</h2>
            <input required name="name" placeholder="Category name" className={input} />
            <input required name="slug" placeholder="url-slug" className={input} />
            <button disabled={pending} className={`${button} sm:col-span-2`}>Add category</button>
          </form>
        )}
        <form
          action={(formData) => run(() => saveRestaurantProduct(restaurantId, formData))}
          className="grid gap-3 rounded-3xl border border-orange-100 bg-white p-5 shadow-sm sm:grid-cols-2"
        >
          <h2 className="text-lg font-black sm:col-span-2">Add product</h2>
          <select required name="category_id" defaultValue="" className={input}>
            <option value="" disabled>Select category</option>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
          <input required name="name" placeholder="Product name" className={input} />
          <input required name="price" type="number" min="0" step="0.01" placeholder="Price" className={input} />
          <input name="description" placeholder="Description (optional)" className={input} />
          {role !== "staff" && (
            <input name="image" type="file" accept="image/jpeg,image/png,image/webp,image/avif" className={`${input} sm:col-span-2`} />
          )}
          <button disabled={pending || categories.length === 0} className={`${button} sm:col-span-2`}>Add unavailable product</button>
          {role === "staff" && <p className="text-xs text-stone-500 sm:col-span-2">Staff may add products and update availability. Only owners and managers may manage product images, categories, or delete products.</p>}
        </form>
      </section>

      <section className="rounded-3xl border border-orange-100 bg-white p-5 shadow-sm">
        <h2 className="text-xl font-black">Categories</h2>
        {!categories.length ? <p className="mt-3 text-sm text-stone-500">No categories found.</p> : (
          <ul className="mt-4 divide-y divide-orange-100">
            {categories.map((category) => (
              <li key={category.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div><p className="font-bold">{category.name}</p><p className="text-xs text-stone-500">{category.slug} · {category.is_active ? "Active" : "Inactive"}</p></div>
                {canManageCategories && (
                  <div className="flex gap-2">
                    <button disabled={pending} className={button} onClick={() => run(() => updateRestaurantCategory(restaurantId, category.id, !category.is_active))}>{category.is_active ? "Deactivate" : "Activate"}</button>
                    <button disabled={pending} className="rounded-full border border-red-200 px-4 py-2 text-xs font-bold text-red-700 disabled:opacity-60" onClick={() => { if (window.confirm("Delete this category? Products may prevent deletion.")) run(() => removeRestaurantCategory(restaurantId, category.id)); }}>Delete</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-3xl border border-orange-100 bg-white p-5 shadow-sm">
        <h2 className="text-xl font-black">Products</h2>
        {!products.length ? <p className="mt-3 text-sm text-stone-500">No products found.</p> : (
          <ul className="mt-4 divide-y divide-orange-100">
            {products.map((product) => (
              <li key={product.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div className="min-w-0">
                  <p className="break-words font-bold">{product.name}</p>
                  <p className="mt-1 text-sm text-stone-500">{product.description || "No description"} · ₱{product.price.toFixed(2)} · {categories.find((category) => category.id === product.category_id)?.name ?? "Category unavailable"}</p>
                  <p className="mt-1 text-xs font-semibold text-stone-500">{product.is_available ? "Available" : "Unavailable"}</p>
                </div>
                <div className="flex gap-2">
                  <button disabled={pending} className={button} onClick={() => run(() => updateRestaurantProduct(restaurantId, product.id, !product.is_available))}>{product.is_available ? "Mark unavailable" : "Mark available"}</button>
                  {canManageCategories && (
                    <form action={(formData) => run(() => replaceRestaurantProductImage(restaurantId, product.id, formData))} className="flex items-center gap-2">
                      <input name="image" type="file" required accept="image/jpeg,image/png,image/webp,image/avif" aria-label={`Replace image for ${product.name}`} className="max-w-44 text-xs" />
                      <button disabled={pending} className="rounded-full border border-orange-200 px-3 py-2 text-xs font-bold text-orange-800 disabled:opacity-60">Replace image</button>
                    </form>
                  )}
                  {canManageCategories && <button disabled={pending} className="rounded-full border border-red-200 px-4 py-2 text-xs font-bold text-red-700 disabled:opacity-60" onClick={() => { if (window.confirm("Delete this product?")) run(() => removeRestaurantProduct(restaurantId, product.id)); }}>Delete</button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
