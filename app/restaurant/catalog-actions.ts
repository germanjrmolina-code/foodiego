"use server";

import { revalidatePath } from "next/cache";
import {
  requireRestaurantForAction,
  UUID_PATTERN,
} from "@/lib/management/authorization";
import {
  removeProductImage,
  uploadProductImage,
  validateProductImage,
} from "@/lib/management/product-images";

type ActionResult = { success: true } | { success: false; message: string };

function field(formData: FormData, key: string, limit = 200) {
  const entry = formData.get(key);
  return typeof entry === "string" ? entry.trim().slice(0, limit) : "";
}

function fail(message: string): ActionResult {
  return { success: false, message };
}

export async function saveRestaurantCategory(
  restaurantId: string,
  formData: FormData
): Promise<ActionResult> {
  const name = field(formData, "name");
  const slug = field(formData, "slug", 100).toLowerCase();
  if (!name || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return fail("Enter a category name and valid URL slug.");
  }
  const { supabase, error: authorizationError } =
    await requireRestaurantForAction(restaurantId, ["owner", "manager"], true);
  if (authorizationError) return fail(authorizationError);
  const { error } = await supabase
    .from("categories")
    .insert({ restaurant_id: restaurantId, name, slug });
  if (error) {
    console.error("Unable to create restaurant category.", error);
    return fail("The category could not be created. Check for a duplicate slug.");
  }
  revalidatePath(`/restaurant/${restaurantId}/catalog`);
  revalidatePath("/admin/catalog");
  return { success: true };
}

export async function updateRestaurantCategory(
  restaurantId: string,
  categoryId: string,
  active: boolean
): Promise<ActionResult> {
  if (!UUID_PATTERN.test(categoryId) || typeof active !== "boolean") {
    return fail("The category update is invalid.");
  }
  const { supabase, error: authorizationError } =
    await requireRestaurantForAction(restaurantId, ["owner", "manager"], true);
  if (authorizationError) return fail(authorizationError);
  const { error } = await supabase
    .from("categories")
    .update({ is_active: active })
    .eq("id", categoryId)
    .eq("restaurant_id", restaurantId);
  if (error) {
    console.error("Unable to update restaurant category.", error);
    return fail("The category could not be updated.");
  }
  revalidatePath(`/restaurant/${restaurantId}/catalog`);
  revalidatePath("/admin/catalog");
  return { success: true };
}

export async function removeRestaurantCategory(
  restaurantId: string,
  categoryId: string
): Promise<ActionResult> {
  if (!UUID_PATTERN.test(categoryId)) return fail("The category selection is invalid.");
  const { supabase, error: authorizationError } =
    await requireRestaurantForAction(restaurantId, ["owner", "manager"], true);
  if (authorizationError) return fail(authorizationError);
  const { error } = await supabase
    .from("categories")
    .delete()
    .eq("id", categoryId)
    .eq("restaurant_id", restaurantId);
  if (error) {
    console.error("Unable to delete restaurant category.", error);
    return fail("The category could not be deleted. Products may still depend on it.");
  }
  revalidatePath(`/restaurant/${restaurantId}/catalog`);
  revalidatePath("/admin/catalog");
  return { success: true };
}

export async function saveRestaurantProduct(
  restaurantId: string,
  formData: FormData
): Promise<ActionResult> {
  const categoryId = field(formData, "category_id");
  const name = field(formData, "name");
  const description = field(formData, "description", 2000);
  const price = Number(field(formData, "price"));
  if (
    !UUID_PATTERN.test(categoryId) ||
    !name ||
    !Number.isFinite(price) ||
    price < 0 ||
    price > 1000000
  ) {
    return fail("Enter a valid category, product name, and price.");
  }
  const authorization = await requireRestaurantForAction(restaurantId, undefined, true);
  if (authorization.error) return fail(authorization.error);
  const { supabase } = authorization;
  const { data: category, error: categoryError } = await supabase
    .from("categories")
    .select("id")
    .eq("id", categoryId)
    .eq("restaurant_id", restaurantId)
    .maybeSingle();
  if (categoryError) return fail("The product category could not be verified.");
  if (!category) return fail("Choose a category belonging to this restaurant.");
  const { data: existingProducts, error: duplicateError } = await supabase
    .from("products")
    .select("name")
    .eq("restaurant_id", restaurantId);
  if (duplicateError) return fail("Existing products could not be checked.");
  if (existingProducts?.some((product) => product.name?.trim().toLocaleLowerCase() === name.toLocaleLowerCase())) {
    return fail("A product with this name already exists in this restaurant.");
  }
  const imageEntry = formData.get("image");
  let imagePath: string | null = null;
  if (imageEntry instanceof File && imageEntry.size > 0) {
    if (authorization.membership?.role === "staff") {
      return fail("Only restaurant owners and managers may upload product images.");
    }
    const image = validateProductImage(imageEntry);
    if (!image.success) return fail(image.message);
    const uploaded = await uploadProductImage(supabase, restaurantId, image.file);
    if (!uploaded.success) return fail(uploaded.message);
    imagePath = uploaded.path;
  }
  const { error } = await supabase.rpc("create_restaurant_product", {
    p_restaurant_id: restaurantId,
    p_category_id: categoryId,
    p_name: name,
    p_description: description,
    p_price: price,
    p_image_path: imagePath,
  });
  if (error) {
    console.error("Unable to create restaurant product.", error);
    await removeProductImage(supabase, imagePath);
    if (error.code === "23505") {
      return fail("A product with this name already exists in this restaurant.");
    }
    return fail("The product could not be created. Confirm the category belongs to this restaurant.");
  }
  revalidatePath(`/restaurant/${restaurantId}/catalog`);
  revalidatePath("/admin/catalog");
  return { success: true };
}

export async function updateRestaurantProduct(
  restaurantId: string,
  productId: string,
  available: boolean
): Promise<ActionResult> {
  if (!UUID_PATTERN.test(productId) || typeof available !== "boolean") {
    return fail("The product update is invalid.");
  }
  const { supabase, error: authorizationError } =
    await requireRestaurantForAction(restaurantId, undefined, true);
  if (authorizationError) return fail(authorizationError);
  const { data: updatedProduct, error } = await supabase
    .from("products")
    .update({ is_available: available })
    .eq("id", productId)
    .eq("restaurant_id", restaurantId)
    .select("id")
    .maybeSingle();
  if (error) {
    console.error("Unable to update restaurant product.", error);
    return fail("The product could not be updated.");
  }
  if (!updatedProduct) return fail("The product could not be found.");
  revalidatePath(`/restaurant/${restaurantId}/catalog`);
  revalidatePath("/admin/catalog");
  return { success: true };
}

export async function replaceRestaurantProductImage(
  restaurantId: string,
  productId: string,
  formData: FormData
): Promise<ActionResult> {
  if (!UUID_PATTERN.test(productId)) return fail("The product selection is invalid.");
  const { supabase, error: authorizationError } =
    await requireRestaurantForAction(restaurantId, ["owner", "manager"], true);
  if (authorizationError) return fail(authorizationError);
  const imageEntry = formData.get("image");
  if (!(imageEntry instanceof File) || imageEntry.size === 0) {
    return fail("Choose an image to replace the current image.");
  }
  const image = validateProductImage(imageEntry);
  if (!image.success) return fail(image.message);
  const uploaded = await uploadProductImage(supabase, restaurantId, image.file);
  if (!uploaded.success) return fail(uploaded.message);
  const { data: previousImagePath, error } = await supabase.rpc(
    "replace_restaurant_product_image",
    {
      p_product_id: productId,
      p_restaurant_id: restaurantId,
      p_image_path: uploaded.path,
    }
  );
  if (error) {
    console.error("Unable to replace restaurant product image.", error);
    await removeProductImage(supabase, uploaded.path);
    return fail("The product image could not be updated.");
  }
  await removeProductImage(supabase, previousImagePath);
  revalidatePath(`/restaurant/${restaurantId}/catalog`);
  revalidatePath("/admin/catalog");
  return { success: true };
}

export async function removeRestaurantProduct(
  restaurantId: string,
  productId: string
): Promise<ActionResult> {
  if (!UUID_PATTERN.test(productId)) return fail("The product selection is invalid.");
  const { supabase, error: authorizationError } =
    await requireRestaurantForAction(restaurantId, ["owner", "manager"], true);
  if (authorizationError) return fail(authorizationError);
  const { data: product, error: productError } = await supabase
    .from("products")
    .select("image_path")
    .eq("id", productId)
    .eq("restaurant_id", restaurantId)
    .maybeSingle();
  if (productError) {
    console.error("Unable to load product image information before deletion.", productError);
    return fail("The product image could not be verified, so the product was not deleted.");
  }
  if (!product) return fail("The product could not be found.");
  const { data: deletedProduct, error } = await supabase
    .from("products")
    .delete()
    .eq("id", productId)
    .eq("restaurant_id", restaurantId)
    .select("id")
    .maybeSingle();
  if (error) {
    console.error("Unable to delete restaurant product.", error);
    return fail("The product could not be deleted.");
  }
  if (!deletedProduct) return fail("The product could not be found.");
  await removeProductImage(supabase, product.image_path);
  revalidatePath(`/restaurant/${restaurantId}/catalog`);
  revalidatePath("/admin/catalog");
  return { success: true };
}
