"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { updateRestaurantSettings } from "@/app/restaurant/actions";

export default function RestaurantSettings({
  restaurantId,
  name,
  slug,
  city,
}: {
  restaurantId: string;
  name: string;
  slug: string;
  city: string;
}) {
  const router = useRouter();
  const [restaurantName, setRestaurantName] = useState(name);
  const [restaurantSlug, setRestaurantSlug] = useState(slug);
  const [restaurantCity, setRestaurantCity] = useState(city);
  const [message, setMessage] = useState("");
  const [messageKind, setMessageKind] = useState<"success" | "error">("success");
  const [isPending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    const formData = new FormData(event.currentTarget);

    startTransition(async () => {
      const result = await updateRestaurantSettings(restaurantId, formData);
      setMessageKind(result.success ? "success" : "error");
      setMessage(result.message);
      if (result.success) router.refresh();
    });
  }

  const inputClass =
    "mt-2 w-full rounded-xl border border-orange-100 bg-white px-4 py-3 text-sm text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-orange-400 focus:ring-4 focus:ring-orange-100";

  return (
    <form onSubmit={submit} className="mt-6" noValidate>
      {message && (
        <p
          role={messageKind === "error" ? "alert" : "status"}
          className={`mb-5 rounded-xl border p-4 text-sm leading-6 ${
            messageKind === "success"
              ? "border-green-200 bg-green-50 text-green-800"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {message}
        </p>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="restaurant-name" className="text-sm font-bold">
            Restaurant name
          </label>
          <input
            id="restaurant-name"
            name="name"
            required
            maxLength={200}
            value={restaurantName}
            onChange={(event) => setRestaurantName(event.target.value)}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="restaurant-slug" className="text-sm font-bold">
            Restaurant slug
          </label>
          <input
            id="restaurant-slug"
            name="slug"
            required
            maxLength={100}
            value={restaurantSlug}
            onChange={(event) =>
              setRestaurantSlug(event.target.value.toLowerCase())
            }
            className={inputClass}
            placeholder="example-restaurant"
          />
          <p className="mt-2 text-xs leading-5 text-stone-500">
            Use lowercase letters, numbers, and hyphens only.
          </p>
        </div>

        <div>
          <label htmlFor="restaurant-city" className="text-sm font-bold">
            City
          </label>
          <input
            id="restaurant-city"
            name="city"
            maxLength={100}
            value={restaurantCity}
            onChange={(event) => setRestaurantCity(event.target.value)}
            className={inputClass}
            placeholder="City or municipality"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={isPending}
        className="mt-6 w-full rounded-full bg-orange-500 px-6 py-3.5 font-bold text-white shadow-sm transition hover:bg-orange-600 disabled:cursor-wait disabled:opacity-60 sm:w-auto"
      >
        {isPending ? "Saving…" : "Save settings"}
      </button>
    </form>
  );
}
