import type { Database } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/client";
import { toPhpAmount } from "@/lib/currency";

type Restaurant = Database["public"]["Tables"]["restaurants"]["Row"];
type Category = Database["public"]["Tables"]["categories"]["Row"];
type Product = Database["public"]["Tables"]["products"]["Row"];

export type CustomerMenuProduct = Pick<
  Product,
  "id" | "restaurant_id" | "category_id" | "name" | "description" | "price" | "image_path"
> & {
  restaurantName: string;
  categoryName: string;
  emoji: string;
  imageUrl: string | null;
};

export type CustomerMenu = {
  restaurants: Pick<Restaurant, "id" | "name">[];
  categories: Pick<Category, "id" | "restaurant_id" | "name" | "display_order">[];
  products: CustomerMenuProduct[];
};

export function getCustomerMenuEmoji(name: string, categoryName: string) {
  const normalizedName = name.trim().toLocaleLowerCase();
  if (normalizedName.includes("pizza")) return "🍕";
  if (normalizedName.includes("burger") || normalizedName.includes("sandwich")) return "🍔";
  if (normalizedName.includes("fries") || normalizedName.includes("garlic bread")) return "🍟";
  if (normalizedName.includes("chicken")) return "🍗";
  if (normalizedName.includes("shake") || normalizedName.includes("tea") || normalizedName.includes("cooler")) return "🥤";
  if (normalizedName.includes("rice")) return "🍚";

  switch (categoryName.trim().toLocaleLowerCase()) {
    case "pizza": return "🍕";
    case "burgers": return "🍔";
    case "chicken": return "🍗";
    case "sides": return "🍟";
    case "drinks": return "🥤";
    case "rice meals": return "🍚";
    default: return "🍽️";
  }
}

function isKnownIncorrectProductImage(name: string) {
  return name.trim().toLocaleLowerCase() === "classic cheeseburger";
}

export async function fetchCustomerMenu(): Promise<CustomerMenu> {
  const supabase = createClient();
  const { data: restaurants, error: restaurantError } = await supabase
    .from("restaurants")
    .select("id, name")
    .eq("is_active", true)
    .order("name");

  if (restaurantError) {
    throw restaurantError;
  }

  if (restaurants.length === 0) {
    return { restaurants: [], categories: [], products: [] };
  }

  const restaurantIds = restaurants.map((restaurant) => restaurant.id);
  const [categoryResult, productResult] = await Promise.all([
    supabase
      .from("categories")
      .select("id, restaurant_id, name, display_order")
      .in("restaurant_id", restaurantIds)
      .eq("is_active", true)
      .order("display_order"),
    supabase
      .from("products")
      .select("id, restaurant_id, category_id, name, description, price, image_path")
      .in("restaurant_id", restaurantIds)
      .eq("is_available", true)
      .order("name"),
  ]);

  if (categoryResult.error) {
    throw categoryResult.error;
  }
  if (productResult.error) {
    throw productResult.error;
  }

  const restaurantNames = new Map(
    restaurants.map((restaurant) => [restaurant.id, restaurant.name])
  );
  const categoryNames = new Map(
    categoryResult.data.map((category) => [category.id, category.name])
  );

  return {
    restaurants,
    categories: categoryResult.data,
    products: productResult.data.map((product) => {
      const categoryName = categoryNames.get(product.category_id) ?? "Menu";
      return {
        ...product,
        price: toPhpAmount(product.price),
        restaurantName: restaurantNames.get(product.restaurant_id) ?? "Restaurant",
        categoryName,
        emoji: getCustomerMenuEmoji(product.name, categoryName),
        imageUrl:
          product.image_path && !isKnownIncorrectProductImage(product.name)
            ? supabase.storage.from("product-images").getPublicUrl(product.image_path).data.publicUrl
            : null,
      };
    }),
  };
}

export async function fetchAvailableProductsByIds(ids: string[]) {
  if (ids.length === 0) {
    return [];
  }

  const { data, error } = await createClient()
    .from("products")
    .select("id, name, description, price")
    .in("id", ids)
    .eq("is_available", true);

  if (error) {
    throw error;
  }

  return data.map((product) => ({
    ...product,
    price: toPhpAmount(product.price),
  }));
}
