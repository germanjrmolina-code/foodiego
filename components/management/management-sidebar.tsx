import Link from "next/link";

export type ManagementArea = "admin" | "restaurant";
type RestaurantRole = "owner" | "manager" | "staff";

const adminLinks = [
  ["Overview", "/admin/dashboard"],
  ["Restaurants", "/admin/restaurants"],
  ["Staff memberships", "/admin/staff"],
  ["Customers", "/admin/customers"],
  ["Products & categories", "/admin/catalog"],
  ["Orders", "/admin/orders"],
] as const;

export function ManagementSidebar({
  area,
  active,
  restaurantId,
  restaurantRole,
}: {
  area: ManagementArea;
  active: string;
  restaurantId?: string;
  restaurantRole?: RestaurantRole;
}) {
  const restaurantRoot = restaurantId
    ? `/restaurant/${encodeURIComponent(restaurantId)}`
    : "/restaurant/dashboard";
  const restaurantLinks: ReadonlyArray<readonly [string, string]> = restaurantId
    ? [
        ["Overview", "/restaurant/dashboard"],
        ["Incoming orders", `${restaurantRoot}/orders`],
        ["Order history", `${restaurantRoot}/history`],
        ["Products & categories", `${restaurantRoot}/catalog`],
        ...(restaurantRole === "owner" || restaurantRole === "manager"
          ? [
              ["Staff memberships", `${restaurantRoot}/staff`] as const,
              ["Restaurant settings", `${restaurantRoot}/settings`] as const,
            ]
          : []),
      ]
    : [["Overview", "/restaurant/dashboard"]];
  const links: ReadonlyArray<readonly [string, string]> =
    area === "admin" ? adminLinks : restaurantLinks;

  return (
    <aside className="mb-7 rounded-3xl border border-orange-100 bg-white p-4 shadow-sm lg:mb-0 lg:w-64 lg:shrink-0 lg:self-start">
      <Link href="/management" className="block px-3 py-2 text-lg font-black">
        Foodie<span className="text-orange-500">Go.</span>
        <span className="mt-1 block text-xs font-bold uppercase tracking-wider text-stone-500">
          {area === "admin" ? "Platform administration" : "Restaurant operations"}
        </span>
      </Link>
      <nav aria-label={`${area} management`} className="mt-4 grid gap-1 sm:grid-cols-2 lg:grid-cols-1">
        {links.map(([label, href]) => (
          <Link
            key={href}
            href={href}
            aria-current={active === label ? "page" : undefined}
            className={`rounded-xl px-3 py-2.5 text-sm font-bold transition ${
              active === label
                ? "bg-orange-100 text-orange-900"
                : "text-stone-600 hover:bg-orange-50 hover:text-orange-800"
            }`}
          >
            {label}
          </Link>
        ))}
        <Link
          href="/#menu"
          className="rounded-xl px-3 py-2.5 text-sm font-bold text-stone-600 transition hover:bg-orange-50 hover:text-orange-800"
        >
          Customer storefront
        </Link>
      </nav>
    </aside>
  );
}

export function ManagementLayout({
  area,
  active,
  children,
  restaurantId,
  restaurantRole,
}: {
  area: ManagementArea;
  active: string;
  children: React.ReactNode;
  restaurantId?: string;
  restaurantRole?: RestaurantRole;
}) {
  return (
    <main className="min-h-screen bg-[#fffaf3] px-4 py-6 text-[#29251f] sm:px-7 sm:py-9 lg:px-10 lg:py-10">
      <div className="mx-auto max-w-[1440px] lg:flex lg:items-start lg:gap-7">
        <ManagementSidebar
          area={area}
          active={active}
          restaurantId={restaurantId}
          restaurantRole={restaurantRole}
        />
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </main>
  );
}
