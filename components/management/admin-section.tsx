"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  createCategory,
  createProduct,
  createRestaurant,
  createStaffMembership,
  deleteCategory,
  deleteProduct,
  deleteRestaurant,
  deleteStaffMembership,
  setCategoryActive,
  setProductAvailable,
  updateRestaurantState,
  updateRestaurantDetails,
  updateStaffMembership,
  updateCategoryDetails,
  updateProductDetails,
} from "@/app/admin/actions";

export type AdminSectionData = {
  title: string;
  description: string;
  columns: string[];
  rows: Array<Record<string, string | number | boolean | undefined>>;
  restaurants?: Array<{ id: string; name: string }>;
  categories?: Array<{ id: string; restaurantId: string; name: string }>;
  error?: string;
};

type AdminAction = (formData: FormData) => Promise<
  { success: true } | { success: false; message: string }
>;

export default function AdminSection({ data }: { data: AdminSectionData }) {
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("");
  const [messageKind, setMessageKind] = useState<"success" | "error">("success");
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  const rows = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return data.rows;
    return data.rows.filter((row) =>
      Object.values(row).some(
        (value) =>
          (typeof value === "string" || typeof value === "number") &&
          String(value).toLowerCase().includes(normalized)
      )
    );
  }, [data.rows, query]);

  function submit(action: AdminAction, formData: FormData) {
    setMessage("");
    startTransition(async () => {
      try {
        const result = await action(formData);
        setMessageKind(result.success ? "success" : "error");
        setMessage(result.success ? "Changes saved." : result.message);
        if (result.success) router.refresh();
      } catch (error) {
        console.error("Platform management action failed.", error);
        setMessageKind("error");
        setMessage("The change could not be completed. Please try again.");
      }
    });
  }

  function handler(action: AdminAction) {
    return (formData: FormData) => submit(action, formData);
  }

  return (
    <div className="space-y-6">
      {message && (
        <p
          role={messageKind === "error" ? "alert" : "status"}
          className={`rounded-xl border bg-white px-4 py-3 text-sm font-semibold ${
            messageKind === "error"
              ? "border-red-200 text-red-800"
              : "border-green-200 text-green-800"
          }`}
        >
          {message}
        </p>
      )}

      <CreationForm
        data={data}
        disabled={isPending}
        handlers={{
          createRestaurant: handler(createRestaurant),
          createStaff: handler(createStaffMembership),
          createCategory: handler(createCategory),
          createProduct: handler(createProduct),
        }}
      />

      <section className="rounded-3xl border border-orange-100 bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-black">{data.title} records</h2>
            <p className="mt-1 text-sm text-stone-500">
              Showing {rows.length} of {data.rows.length} loaded records.
            </p>
          </div>
          <label className="w-full sm:max-w-xs">
            <span className="sr-only">Search {data.title}</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search records"
              className="w-full rounded-xl border border-orange-100 px-4 py-2.5 text-sm outline-none focus:border-orange-400 focus:ring-4 focus:ring-orange-100"
            />
          </label>
        </div>

        {!rows.length ? (
          <p className="mt-5 rounded-2xl bg-[#fffaf3] p-5 text-sm text-stone-600">
            {data.rows.length ? "No records match that search." : "No records found."}
          </p>
        ) : (
          <>
            <div className="mt-5 space-y-3 md:hidden">
              {rows.map((row) => (
                <article key={String(row.id)} className="rounded-2xl border border-orange-100 bg-[#fffaf3] p-4">
                  {data.columns.map((column) => (
                    <p key={column} className="mb-2 break-words text-sm last:mb-0">
                      <span className="font-bold text-stone-500">{column}: </span>
                      <span>{formatValue(row[column])}</span>
                    </p>
                  ))}
                  <RowActions
                    row={row}
                    section={data.title}
                    disabled={isPending}
                    onSubmit={submit}
                    categories={data.categories ?? []}
                  />
                </article>
              ))}
            </div>
            <div className="mt-5 hidden overflow-x-auto md:block">
              <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-orange-100 text-xs uppercase tracking-wide text-stone-500">
                    {data.columns.map((column) => (
                      <th key={column} scope="col" className="px-3 py-3 font-bold">
                        {column}
                      </th>
                    ))}
                    <th scope="col" className="px-3 py-3 font-bold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={String(row.id)} className="border-b border-stone-100 last:border-0">
                      {data.columns.map((column) => (
                        <td key={column} className="max-w-sm break-words px-3 py-3">
                          {formatValue(row[column])}
                        </td>
                      ))}
                      <td className="px-3 py-3">
                        <RowActions
                          row={row}
                          section={data.title}
                          disabled={isPending}
                          onSubmit={submit}
                          categories={data.categories ?? []}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function formatValue(value: string | number | boolean | undefined) {
  if (value === undefined) return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

function CreationForm({
  data,
  disabled,
  handlers,
}: {
  data: AdminSectionData;
  disabled: boolean;
  handlers: {
    createRestaurant: (formData: FormData) => void;
    createStaff: (formData: FormData) => void;
    createCategory: (formData: FormData) => void;
    createProduct: (formData: FormData) => void;
  };
}) {
  const fieldClass =
    "w-full rounded-xl border border-orange-100 bg-white px-3 py-2.5 text-sm outline-none focus:border-orange-400 focus:ring-4 focus:ring-orange-100";
  const buttonClass =
    "rounded-full bg-orange-500 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-orange-600 disabled:opacity-60";

  if (data.title === "Restaurants") {
    return (
      <form action={handlers.createRestaurant} className="grid gap-3 rounded-3xl border border-orange-100 bg-white p-5 shadow-sm sm:grid-cols-3">
        <h2 className="text-lg font-black sm:col-span-3">Create restaurant</h2>
        <input required name="name" placeholder="Restaurant name" className={fieldClass} />
        <input required name="slug" placeholder="url-slug" className={fieldClass} />
        <input name="city" placeholder="City (optional)" className={fieldClass} />
        <button disabled={disabled} className={`${buttonClass} sm:col-span-3`}>Create inactive restaurant</button>
      </form>
    );
  }

  if (data.title === "Staff memberships") {
    return (
      <form action={handlers.createStaff} className="grid gap-3 rounded-3xl border border-orange-100 bg-white p-5 shadow-sm sm:grid-cols-2 lg:grid-cols-4">
        <h2 className="text-lg font-black sm:col-span-2 lg:col-span-4">Assign restaurant staff</h2>
        <select required name="restaurant_id" defaultValue="" className={fieldClass}>
          <option value="" disabled>Select restaurant</option>
          {(data.restaurants ?? []).map((restaurant) => (
            <option key={restaurant.id} value={restaurant.id}>{restaurant.name}</option>
          ))}
        </select>
        <input required name="user_id" placeholder="Existing profile UUID" className={fieldClass} />
        <select required name="role" defaultValue="staff" className={fieldClass}>
          <option value="staff">Staff</option>
          <option value="manager">Manager</option>
          <option value="owner">Owner</option>
        </select>
        <button disabled={disabled} className={buttonClass}>Assign membership</button>
        <p className="text-xs leading-5 text-stone-500 sm:col-span-2 lg:col-span-4">
          Use an existing profile ID. Restaurant roles do not grant platform administrator privileges.
        </p>
      </form>
    );
  }

  if (data.title === "Products & categories") {
    return (
      <div className="grid gap-4 xl:grid-cols-2">
        <form action={handlers.createCategory} className="grid gap-3 rounded-3xl border border-orange-100 bg-white p-5 shadow-sm sm:grid-cols-2">
          <h2 className="text-lg font-black sm:col-span-2">Create category</h2>
          <select required name="restaurant_id" defaultValue="" className={fieldClass}>
            <option value="" disabled>Select restaurant</option>
            {(data.restaurants ?? []).map((restaurant) => (
              <option key={restaurant.id} value={restaurant.id}>{restaurant.name}</option>
            ))}
          </select>
          <input required name="name" placeholder="Category name" className={fieldClass} />
          <input required name="slug" placeholder="url-slug" className={fieldClass} />
          <button disabled={disabled} className={buttonClass}>Create category</button>
        </form>
        <form action={handlers.createProduct} className="grid gap-3 rounded-3xl border border-orange-100 bg-white p-5 shadow-sm sm:grid-cols-2">
          <h2 className="text-lg font-black sm:col-span-2">Create product</h2>
          <select required name="restaurant_id" defaultValue="" className={fieldClass}>
            <option value="" disabled>Select restaurant</option>
            {(data.restaurants ?? []).map((restaurant) => (
              <option key={restaurant.id} value={restaurant.id}>{restaurant.name}</option>
            ))}
          </select>
          <select required name="category_id" defaultValue="" className={fieldClass}>
            <option value="" disabled>Select category</option>
            {(data.categories ?? []).map((category) => (
              <option key={category.id} value={category.id}>
                {category.name} — {(data.restaurants ?? []).find((restaurant) => restaurant.id === category.restaurantId)?.name ?? "Restaurant"}
              </option>
            ))}
          </select>
          <input required name="name" placeholder="Product name" className={fieldClass} />
          <input required name="price" type="number" min="0" step="0.01" placeholder="Price" className={fieldClass} />
          <input name="description" placeholder="Description (optional)" className={`${fieldClass} sm:col-span-2`} />
          <input name="image" type="file" accept="image/jpeg,image/png,image/webp,image/avif" className={`${fieldClass} sm:col-span-2`} />
          <button disabled={disabled} className={`${buttonClass} sm:col-span-2`}>Create unavailable product</button>
        </form>
      </div>
    );
  }
  return null;
}

function RowActions({
  row,
  section,
  disabled,
  onSubmit,
  categories,
}: {
  row: Record<string, string | number | boolean | undefined>;
  section: string;
  disabled: boolean;
  onSubmit: (action: AdminAction, formData: FormData) => void;
  categories: NonNullable<AdminSectionData["categories"]>;
}) {
  const id = typeof row.id === "string" ? row.id : "";
  const formClass = "inline-flex flex-wrap items-center gap-2";
  const button = "rounded-full border border-orange-200 bg-white px-3 py-1.5 text-xs font-bold text-orange-800 hover:bg-orange-50 disabled:opacity-50";

  if (section === "Restaurants") {
    const formData = new FormData();
    formData.set("id", id);
    formData.set("is_active", row.isActive === true ? "false" : "true");
    return (
      <div className={formClass}>
        <Link
          href={`/restaurant/${encodeURIComponent(id)}/orders`}
          aria-label={`Manage ${String(row.name ?? "restaurant")}`}
          className={button}
        >
          Manage
        </Link>
        <details className="relative">
          <summary className="cursor-pointer rounded-full border border-orange-200 px-3 py-1.5 text-xs font-bold">Edit</summary>
          <form action={(formData) => onSubmit(updateRestaurantDetails, formData)} className="absolute right-0 z-10 mt-2 grid w-64 gap-2 rounded-xl border border-orange-100 bg-white p-3 shadow-lg">
            <input type="hidden" name="id" value={id} />
            <input required name="name" defaultValue={String(row.name ?? "")} aria-label="Restaurant name" className="rounded-lg border border-orange-100 px-3 py-2 text-sm" />
            <input required name="slug" defaultValue={String(row.slug ?? "")} aria-label="Restaurant slug" className="rounded-lg border border-orange-100 px-3 py-2 text-sm" />
            <input name="city" defaultValue={String(row.city ?? "")} aria-label="Restaurant city" className="rounded-lg border border-orange-100 px-3 py-2 text-sm" />
            <button disabled={disabled} className={button}>Save details</button>
          </form>
        </details>
        <button type="button" disabled={disabled} className={button} onClick={() => onSubmit(updateRestaurantState, formData)}>
          {row.isActive === true ? "Deactivate" : "Activate"}
        </button>
        <ConfirmDelete id={id} disabled={disabled} action={deleteRestaurant} onSubmit={onSubmit} label="Delete" />
      </div>
    );
  }

  if (section === "Staff memberships") {
    const role = String(row.Role ?? "");
    const nextRole = role === "owner" ? "manager" : role === "manager" ? "staff" : "owner";
    const roleData = new FormData();
    roleData.set("id", id);
    roleData.set("role", nextRole);
    const deleteData = new FormData();
    deleteData.set("id", id);
    return (
      <div className={formClass}>
        <button type="button" disabled={disabled} className={button} onClick={() => onSubmit(updateStaffMembership, roleData)}>
          Change to {nextRole}
        </button>
        <button type="button" disabled={disabled} className={`${button} border-red-200 text-red-700`} onClick={() => onSubmit(deleteStaffMembership, deleteData)}>
          Remove
        </button>
      </div>
    );
  }

  if (section === "Products & categories") {
    const active = row.isActive === true;
    const availability = new FormData();
    availability.set("id", id);
    availability.set("is_active", String(!active));
    availability.set("is_available", String(!active));
    const isCategory = row.recordType === "category";
    return (
      <div className={formClass}>
        <details className="relative">
          <summary className="cursor-pointer rounded-full border border-orange-200 px-3 py-1.5 text-xs font-bold">Edit</summary>
          {isCategory ? (
            <form action={(formData) => onSubmit(updateCategoryDetails, formData)} className="absolute right-0 z-10 mt-2 grid w-64 gap-2 rounded-xl border border-orange-100 bg-white p-3 shadow-lg">
              <input type="hidden" name="id" value={id} />
              <input required name="name" defaultValue={String(row.name ?? "")} aria-label="Category name" className="rounded-lg border border-orange-100 px-3 py-2 text-sm" />
              <input required name="slug" defaultValue={String(row.slug ?? "")} aria-label="Category slug" className="rounded-lg border border-orange-100 px-3 py-2 text-sm" />
              <button disabled={disabled} className={button}>Save category</button>
            </form>
          ) : (
            <form action={(formData) => onSubmit(updateProductDetails, formData)} className="absolute right-0 z-10 mt-2 grid w-72 gap-2 rounded-xl border border-orange-100 bg-white p-3 shadow-lg">
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="restaurant_id" value={String(row.restaurantId ?? "")} />
              <input required name="name" defaultValue={String(row.name ?? "")} aria-label="Product name" className="rounded-lg border border-orange-100 px-3 py-2 text-sm" />
              <input required name="price" type="number" min="0" step="0.01" defaultValue={String(row.price ?? "")} aria-label="Product price" className="rounded-lg border border-orange-100 px-3 py-2 text-sm" />
              <textarea name="description" defaultValue={String(row.description ?? "")} aria-label="Product description" className="rounded-lg border border-orange-100 px-3 py-2 text-sm" />
              <input name="image" type="file" accept="image/jpeg,image/png,image/webp,image/avif" aria-label="Replace product image" className="rounded-lg border border-orange-100 px-3 py-2 text-sm" />
              <select required name="category_id" defaultValue={String(row.categoryId ?? "")} aria-label="Product category" className="rounded-lg border border-orange-100 px-3 py-2 text-sm">
                {categories.filter((category) => category.restaurantId === row.restaurantId).map((category) => (
                  <option key={category.id} value={category.id}>{category.name}</option>
                ))}
              </select>
              <button disabled={disabled} className={button}>Save product</button>
            </form>
          )}
        </details>
        <button
          type="button"
          disabled={disabled}
          className={button}
          onClick={() => onSubmit(isCategory ? setCategoryActive : setProductAvailable, availability)}
        >
          {active ? "Deactivate" : "Activate"}
        </button>
        {isCategory ? (
          <ConfirmDelete id={id} disabled={disabled} action={deleteCategory} onSubmit={onSubmit} label="Delete category" />
        ) : (
          <ConfirmDelete id={id} disabled={disabled} action={deleteProduct} onSubmit={onSubmit} label="Delete product" />
        )}
      </div>
    );
  }
  return <span className="text-stone-400">—</span>;
}

function ConfirmDelete({
  id,
  disabled,
  action,
  onSubmit,
  label,
}: {
  id: string;
  disabled: boolean;
  action: AdminAction;
  onSubmit: (action: AdminAction, formData: FormData) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      className="rounded-full border border-red-200 bg-white px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"
      onClick={() => {
        if (!window.confirm(`Are you sure you want to ${label.toLowerCase()}? This cannot be undone.`)) {
          return;
        }
        const formData = new FormData();
        formData.set("id", id);
        onSubmit(action, formData);
      }}
    >
      {label}
    </button>
  );
}
