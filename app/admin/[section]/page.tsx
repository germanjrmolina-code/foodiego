import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ManagementLayout } from "@/components/management/management-sidebar";
import AdminSection, {
  type AdminSectionData,
} from "@/components/management/admin-section";
import { requireAdmin } from "@/lib/management/authorization";

type SectionName = "restaurants" | "staff" | "customers" | "catalog" | "orders";

const sectionNames = new Set<SectionName>([
  "restaurants",
  "staff",
  "customers",
  "catalog",
  "orders",
]);

export default function AdminSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#fffaf3] p-8 text-stone-600">
          Loading platform management…
        </main>
      }
    >
      <AdminSectionContent params={params} />
    </Suspense>
  );
}

async function AdminSectionContent({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  await connection();
  const { section } = await params;
  if (!sectionNames.has(section as SectionName)) notFound();

  const context = await requireAdmin();
  if (context.authorizationError) {
    return (
      <ManagementLayout area="admin" active="">
        <div role="alert" className="rounded-2xl border border-red-200 bg-white p-6 text-red-800">
          Administrator access could not be verified.
        </div>
      </ManagementLayout>
    );
  }

  const data = await loadSection(
    context.supabase,
    section as SectionName
  );

  return (
    <ManagementLayout
      area="admin"
      active={data.title === "Staff memberships" ? data.title : data.title}
    >
      <header className="mb-6">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-orange-600">
          Platform administration
        </p>
        <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">
          {data.title}
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-stone-600">
          {data.description}
        </p>
      </header>
      {data.error ? (
        <div role="alert" className="rounded-2xl border border-red-200 bg-white p-6 text-sm text-red-800">
          {data.error}
        </div>
      ) : (
        <AdminSection data={data} />
      )}
    </ManagementLayout>
  );
}

async function loadSection(
  supabase: Awaited<ReturnType<typeof requireAdmin>>["supabase"],
  section: SectionName
): Promise<AdminSectionData> {
  if (section === "restaurants") {
    const [{ data, error }, { data: names }] = await Promise.all([
      supabase
        .from("restaurants")
        .select("id, name, slug, city, is_active, created_at")
        .order("created_at", { ascending: false })
        .limit(500),
      supabase.from("restaurants").select("id, name").order("name").limit(500),
    ]);
    if (error) {
      console.error("Unable to load platform restaurants.", error);
      return emptySection("Restaurants", "Restaurant management.", "Restaurants could not be loaded.");
    }
    return {
      title: "Restaurants",
      description: "Review restaurant records, create new restaurants, and update active status. Deletion may be blocked by dependent records.",
      columns: ["Name", "Slug", "City", "Status", "Created"],
      rows: (data ?? []).map((row) => ({
        id: row.id,
        name: row.name,
        slug: row.slug,
        city: row.city,
        Name: row.name,
        Slug: row.slug,
        City: row.city || "—",
        Status: row.is_active ? "Active" : "Inactive",
        Created: row.created_at,
        isActive: row.is_active,
      })),
      restaurants: (names ?? []).map((row) => ({ id: row.id, name: row.name })),
    };
  }

  if (section === "staff") {
    const { data, error } = await supabase
      .from("restaurant_staff")
      .select("id, user_id, restaurant_id, role, created_at, restaurants(name), profiles(full_name, phone)")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) {
      console.error("Unable to load platform staff memberships.", error);
      return emptySection("Staff memberships", "Restaurant membership management.", "Staff memberships could not be loaded.");
    }
    const { data: restaurants } = await supabase.from("restaurants").select("id, name").order("name").limit(500);
    return {
      title: "Staff memberships",
      description: "Assign existing customer profiles to restaurant roles. These roles never grant platform administrator privileges.",
      columns: ["Restaurant", "Profile", "Phone", "Role", "Membership since"],
      rows: (data ?? []).map((row) => ({
        id: row.id,
        restaurantId: row.restaurant_id,
        userId: row.user_id,
        Restaurant: row.restaurants?.name ?? "Restaurant unavailable",
        Profile: row.profiles?.full_name ?? "Name unavailable",
        Phone: row.profiles?.phone ?? "—",
        Role: row.role,
        "Membership since": row.created_at,
      })),
      restaurants: (restaurants ?? []).map((row) => ({ id: row.id, name: row.name })),
    };
  }

  if (section === "customers") {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, full_name, phone, role, created_at")
      .eq("role", "customer")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) {
      console.error("Unable to load platform customer profiles.", error);
      return emptySection("Customers", "Permitted customer profile overview.", "Customer profiles could not be loaded.");
    }
    return {
      title: "Customers",
      description: "Customer information is limited to profile fields available under the current schema and policies. Email, password, and Auth account controls are not provided.",
      columns: ["Name", "Phone", "Profile ID", "Created"],
      rows: (data ?? []).map((row) => ({
        id: row.id,
        Name: row.full_name ?? "Name unavailable",
        Phone: row.phone ?? "—",
        "Profile ID": row.id,
        Created: row.created_at,
      })),
    };
  }

  if (section === "catalog") {
    const [{ data: products, error: productError }, { data: categories, error: categoryError }, { data: restaurants }] =
      await Promise.all([
        supabase.from("products").select("id, restaurant_id, category_id, name, description, price, image_path, is_available, restaurants(name)").order("name").limit(500),
        supabase.from("categories").select("id, restaurant_id, name, slug, is_active, restaurants(name)").order("name").limit(500),
        supabase.from("restaurants").select("id, name").order("name").limit(500),
      ]);
    if (productError || categoryError) {
      if (productError) console.error("Unable to load platform products.", productError);
      if (categoryError) console.error("Unable to load platform categories.", categoryError);
      return emptySection("Products & categories", "Platform catalog.", "Catalog records could not be loaded.");
    }
    return {
      title: "Products & categories",
      description: "Review catalog records and update availability. New products must reference a category belonging to the selected restaurant.",
      columns: ["Type", "Name", "Restaurant", "Details", "Status"],
      rows: [
        ...(categories ?? []).map((row) => ({
          id: row.id,
          recordType: "category" as const,
          restaurantId: row.restaurant_id,
          name: row.name,
          slug: row.slug,
          Type: "Category",
          Name: row.name,
          Restaurant: row.restaurants?.name ?? "Restaurant unavailable",
          Details: row.slug,
          Status: row.is_active ? "Active" : "Inactive",
          isActive: row.is_active,
        })),
        ...(products ?? []).map((row) => ({
          id: row.id,
          recordType: "product" as const,
          restaurantId: row.restaurant_id,
          name: row.name,
          description: row.description,
          price: row.price,
          categoryId: row.category_id,
          Type: "Product",
          Name: row.name,
          Restaurant: row.restaurants?.name ?? "Restaurant unavailable",
          Details: `Category ${row.category_id} · ${row.price.toFixed(2)}`,
          Status: row.is_available ? "Available" : "Unavailable",
          isActive: row.is_available,
        })),
      ],
      restaurants: (restaurants ?? []).map((row) => ({ id: row.id, name: row.name })),
      categories: (categories ?? []).map((row) => ({
        id: row.id,
        restaurantId: row.restaurant_id,
        name: row.name,
      })),
    };
  }

  const { data, error } = await supabase
    .from("orders")
    .select("id, reference, customer_name, fulfillment, payment_method, subtotal, delivery_fee, total, created_at, restaurant_orders(id, restaurant_id, order_reference, status, subtotal, payment_method, payment_received_at, restaurants(name))")
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) {
    console.error("Unable to load platform orders.", error);
    return emptySection("Orders", "Platform-wide order monitoring.", "Orders could not be loaded.");
  }
  return {
    title: "Orders",
    description: "Parent orders and their restaurant-specific suborders. COD is marked paid only after the restaurant records receipt of cash.",
    columns: ["Reference", "Customer", "Fulfillment", "Payment", "Total", "Restaurant suborders", "Restaurant payment status", "Created"],
    rows: (data ?? []).map((row) => ({
      id: row.id,
      Reference: row.reference,
      Customer: row.customer_name,
      Fulfillment: row.fulfillment,
      Payment: row.payment_method === "cash_on_delivery"
        ? "Cash on Delivery"
        : row.payment_method === "cash_on_pickup"
          ? "Cash on Pickup"
          : "Not recorded",
      Total: row.total.toFixed(2),
      "Restaurant suborders": row.restaurant_orders.map((item) =>
        `${item.restaurants?.name ?? "Restaurant"}: ${item.status}`
      ).join(" · ") || "—",
      "Restaurant payment status": row.restaurant_orders.map((item) => {
        const paymentStatus =
          item.payment_method === "cash_on_delivery"
            ? item.payment_received_at
              ? "Paid"
              : "Unpaid"
            : "Not recorded";
        return `${item.restaurants?.name ?? "Restaurant"}: ${paymentStatus}`;
      }).join(" · ") || "—",
      Created: row.created_at,
    })),
  };
}

function emptySection(
  title: string,
  description: string,
  error: string
): AdminSectionData {
  return { title, description, columns: [], rows: [], error };
}
