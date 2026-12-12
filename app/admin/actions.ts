"use server";

import { revalidatePath } from "next/cache";
import {
  requireAdminForAction,
  UUID_PATTERN,
} from "@/lib/management/authorization";
import type { Database } from "@/lib/database.types";
import {
  removeProductImage,
  uploadProductImage,
  validateProductImage,
} from "@/lib/management/product-images";

type AdminActionResult = { success: true } | { success: false; message: string };
type StaffRole = Database["public"]["Enums"]["restaurant_staff_role"];

function value(formData: FormData, key: string, maxLength = 200) {
  const entry = formData.get(key);
  return typeof entry === "string" ? entry.trim().slice(0, maxLength) : "";
}

function fail(message: string): AdminActionResult {
  return { success: false, message };
}

function revalidateAdmin() {
  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/restaurants");
  revalidatePath("/admin/staff");
  revalidatePath("/admin/catalog");
}

export async function createRestaurant(formData: FormData): Promise<AdminActionResult> {
  const name = value(formData, "name");
  const slug = value(formData, "slug", 100).toLowerCase();
  const city = value(formData, "city", 100);
  if (!name || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return fail("Enter a restaurant name and a valid URL slug.");
  }

  const { supabase, error: authorizationError } = await requireAdminForAction();
  if (authorizationError) return fail(authorizationError);

  const { error } = await supabase.from("restaurants").insert({
    name,
    slug,
    city,
    is_active: false,
  });
  if (error) {
    console.error("Unable to create a restaurant.", error);
    return fail("The restaurant could not be created. Check for a duplicate slug and try again.");
  }
  revalidateAdmin();
  return { success: true };
}

export async function updateRestaurantState(
  formData: FormData
): Promise<AdminActionResult> {
  const id = value(formData, "id");
  const isActive = value(formData, "is_active");
  if (!UUID_PATTERN.test(id) || (isActive !== "true" && isActive !== "false")) {
    return fail("The restaurant update is invalid.");
  }
  const { supabase, error: authorizationError } = await requireAdminForAction();
  if (authorizationError) return fail(authorizationError);
  const { error } = await supabase.rpc("set_restaurant_active", {
    p_restaurant_id: id,
    p_is_active: isActive === "true",
  });
  if (error) {
    console.error("Unable to update restaurant availability.", error);
    return fail("The restaurant could not be updated.");
  }
  revalidateAdmin();
  revalidatePath(`/restaurant/${id}/catalog`);
  return { success: true };
}

export async function updateRestaurantDetails(
  formData: FormData
): Promise<AdminActionResult> {
  const id = value(formData, "id");
  const name = value(formData, "name");
  const slug = value(formData, "slug", 100).toLowerCase();
  const city = value(formData, "city", 100);
  if (
    !UUID_PATTERN.test(id) ||
    !name ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
  ) {
    return fail("Enter a restaurant name and valid URL slug.");
  }
  const { supabase, error: authorizationError } = await requireAdminForAction();
  if (authorizationError) return fail(authorizationError);
  const { error } = await supabase
    .from("restaurants")
    .update({ name, slug, city })
    .eq("id", id);
  if (error) {
    console.error("Unable to update restaurant details.", error);
    return fail("The restaurant details could not be updated. Check for a duplicate slug.");
  }
  revalidateAdmin();
  return { success: true };
}

export async function deleteRestaurant(
  formData: FormData
): Promise<AdminActionResult> {
  const id = value(formData, "id");
  if (!UUID_PATTERN.test(id)) return fail("The restaurant selection is invalid.");
  const { supabase, error: authorizationError } = await requireAdminForAction();
  if (authorizationError) return fail(authorizationError);
  const { error } = await supabase.from("restaurants").delete().eq("id", id);
  if (error) {
    console.error("Unable to delete restaurant.", error);
    return fail("The restaurant could not be deleted. Existing records may depend on it.");
  }
  revalidateAdmin();
  return { success: true };
}

export async function createStaffMembership(
  formData: FormData
): Promise<AdminActionResult> {
  const restaurantId = value(formData, "restaurant_id");
  const userId = value(formData, "user_id");
  const role = value(formData, "role");
  if (
    !UUID_PATTERN.test(restaurantId) ||
    !UUID_PATTERN.test(userId) ||
    !["owner", "manager", "staff"].includes(role)
  ) {
    return fail("Choose a restaurant, valid existing profile UUID, and staff role.");
  }
  const { supabase, error: authorizationError } = await requireAdminForAction();
  if (authorizationError) return fail(authorizationError);
  const { error } = await supabase.rpc("add_restaurant_staff_admin", {
    p_restaurant_id: restaurantId,
    p_user_id: userId,
    p_role: role as StaffRole,
  });
  if (error) {
    console.error("Unable to create restaurant staff membership.", error);
    return fail("The membership could not be created. Confirm the profile exists and is not already assigned.");
  }
  revalidateAdmin();
  revalidatePath("/restaurant/dashboard");
  return { success: true };
}

export async function updateStaffMembership(
  formData: FormData
): Promise<AdminActionResult> {
  const id = value(formData, "id");
  const role = value(formData, "role");
  if (!UUID_PATTERN.test(id) || !["owner", "manager", "staff"].includes(role)) {
    return fail("The membership role update is invalid.");
  }
  const { supabase, error: authorizationError } = await requireAdminForAction();
  if (authorizationError) return fail(authorizationError);
  const { error } = await supabase.rpc("update_restaurant_staff_role_admin", {
    p_membership_id: id,
    p_role: role as StaffRole,
  });
  if (error) {
    console.error("Unable to update restaurant staff membership.", error);
    return fail("The membership role could not be updated.");
  }
  revalidateAdmin();
  return { success: true };
}

export async function deleteStaffMembership(
  formData: FormData
): Promise<AdminActionResult> {
  const id = value(formData, "id");
  if (!UUID_PATTERN.test(id)) return fail("The membership selection is invalid.");
  const { supabase, error: authorizationError } = await requireAdminForAction();
  if (authorizationError) return fail(authorizationError);
  const { error } = await supabase.rpc("remove_restaurant_staff_admin", {
    p_membership_id: id,
  });
  if (error) {
    console.error("Unable to remove restaurant staff membership.", error);
    return fail("The membership could not be removed.");
  }
  revalidateAdmin();
  revalidatePath("/restaurant/dashboard");
  return { success: true };
}

export async function createCategory(
  formData: FormData
): Promise<AdminActionResult> {
  const restaurantId = value(formData, "restaurant_id");
  const name = value(formData, "name");
  const slug = value(formData, "slug", 100).toLowerCase();
  if (
    !UUID_PATTERN.test(restaurantId) ||
    !name ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
  ) {
    return fail("Enter a restaurant, category name, and valid category slug.");
  }
  const { supabase, error: authorizationError } = await requireAdminForAction();
  if (authorizationError) return fail(authorizationError);
  const { error } = await supabase
    .from("categories")
    .insert({ restaurant_id: restaurantId, name, slug });
  if (error) {
    console.error("Unable to create category.", error);
    return fail("The category could not be created. Check for a duplicate restaurant slug.");
  }
  revalidateAdmin();
  revalidatePath(`/restaurant/${restaurantId}/catalog`);
  return { success: true };
}

export async function setCategoryActive(
  formData: FormData
): Promise<AdminActionResult> {
  const id = value(formData, "id");
  const active = value(formData, "is_active");
  if (!UUID_PATTERN.test(id) || (active !== "true" && active !== "false")) {
    return fail("The category update is invalid.");
  }
  const { supabase, error: authorizationError } = await requireAdminForAction();
  if (authorizationError) return fail(authorizationError);
  const { error } = await supabase
    .from("categories")
    .update({ is_active: active === "true" })
    .eq("id", id);
  if (error) {
    console.error("Unable to update category state.", error);
    return fail("The category could not be updated.");
  }
  revalidateAdmin();
  return { success: true };
}

export async function updateCategoryDetails(
  formData: FormData
): Promise<AdminActionResult> {
  const id = value(formData, "id");
  const name = value(formData, "name");
  const slug = value(formData, "slug", 100).toLowerCase();
  if (
    !UUID_PATTERN.test(id) ||
    !name ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
  ) {
    return fail("Enter a category name and valid URL slug.");
  }
  const { supabase, error: authorizationError } = await requireAdminForAction();
  if (authorizationError) return fail(authorizationError);
  const { error } = await supabase
    .from("categories")
    .update({ name, slug })
    .eq("id", id);
  if (error) {
    console.error("Unable to update category details.", error);
    return fail("The category could not be updated. Check for a duplicate restaurant slug.");
  }
  revalidateAdmin();
  return { success: true };
}

export async function deleteCategory(
  formData: FormData
): Promise<AdminActionResult> {
  const id = value(formData, "id");
  if (!UUID_PATTERN.test(id)) return fail("The category selection is invalid.");
  const { supabase, error: authorizationError } = await requireAdminForAction();
  if (authorizationError) return fail(authorizationError);
  const { error } = await supabase.from("categories").delete().eq("id", id);
  if (error) {
    console.error("Unable to delete category.", error);
    return fail("The category could not be deleted. Products may still depend on it.");
  }
  revalidateAdmin();
  return { success: true };
}

export async function createProduct(
  formData: FormData
): Promise<AdminActionResult> {
  const restaurantId = value(formData, "restaurant_id");
  const categoryId = value(formData, "category_id");
  const name = value(formData, "name");
  const price = Number(value(formData, "price"));
  const description = value(formData, "description", 2000);
  if (
    !UUID_PATTERN.test(restaurantId) ||
    !UUID_PATTERN.test(categoryId) ||
    !name ||
    !Number.isFinite(price) ||
    price < 0 ||
    price > 1000000
  ) {
    return fail("Enter a valid restaurant, category, product name, and price.");
  }
  const { supabase, error: authorizationError } = await requireAdminForAction();
  if (authorizationError) return fail(authorizationError);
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
  if (existingProducts?.some((product) => product.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase())) {
    return fail("A product with this name already exists in this restaurant.");
  }
  const imageEntry = formData.get("image");
  let imagePath: string | null = null;
  if (imageEntry instanceof File && imageEntry.size > 0) {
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
    console.error("Unable to create product.", error);
    await removeProductImage(supabase, imagePath);
    if (error.code === "23505") {
      return fail("A product with this name already exists in this restaurant.");
    }
    return fail("The product could not be created. Check that the category belongs to this restaurant.");
  }
  revalidateAdmin();
  revalidatePath(`/restaurant/${restaurantId}/catalog`);
  return { success: true };
}

export async function setProductAvailable(
  formData: FormData
): Promise<AdminActionResult> {
  const id = value(formData, "id");
  const available = value(formData, "is_available");
  if (!UUID_PATTERN.test(id) || (available !== "true" && available !== "false")) {
    return fail("The product availability update is invalid.");
  }
  const { supabase, error: authorizationError } = await requireAdminForAction();
  if (authorizationError) return fail(authorizationError);
  const { data: updatedProduct, error } = await supabase
    .from("products")
    .update({ is_available: available === "true" })
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) {
    console.error("Unable to update product availability.", error);
    return fail("The product could not be updated.");
  }
  if (!updatedProduct) return fail("The product could not be found.");
  revalidateAdmin();
  return { success: true };
}

export async function updateProductDetails(
  formData: FormData
): Promise<AdminActionResult> {
  const id = value(formData, "id");
  const restaurantId = value(formData, "restaurant_id");
  const categoryId = value(formData, "category_id");
  const name = value(formData, "name");
  const description = value(formData, "description", 2000);
  const price = Number(value(formData, "price"));
  if (
    !UUID_PATTERN.test(id) ||
    !UUID_PATTERN.test(restaurantId) ||
    !UUID_PATTERN.test(categoryId) ||
    !name ||
    !Number.isFinite(price) ||
    price < 0 ||
    price > 1000000
  ) {
    return fail("Enter a valid product name, category, and price.");
  }
  const { supabase, error: authorizationError } = await requireAdminForAction();
  if (authorizationError) return fail(authorizationError);
  const { data: category, error: categoryError } = await supabase
    .from("categories")
    .select("id")
    .eq("id", categoryId)
    .eq("restaurant_id", restaurantId)
    .maybeSingle();
  if (categoryError) {
    console.error("Unable to verify product category ownership.", categoryError);
    return fail("The product category could not be verified.");
  }
  if (!category) return fail("Choose a category belonging to this restaurant.");
  const { data: existingProducts, error: duplicateError } = await supabase
    .from("products")
    .select("id, name")
    .eq("restaurant_id", restaurantId);
  if (duplicateError) return fail("Existing products could not be checked.");
  if (existingProducts?.some((product) => product.id !== id && product.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase())) {
    return fail("A product with this name already exists in this restaurant.");
  }
  const imageEntry = formData.get("image");
  let nextImagePath: string | null = null;
  if (imageEntry instanceof File && imageEntry.size > 0) {
    const image = validateProductImage(imageEntry);
    if (!image.success) return fail(image.message);
    const uploaded = await uploadProductImage(supabase, restaurantId, image.file);
    if (!uploaded.success) return fail(uploaded.message);
    nextImagePath = uploaded.path;
  }
  const { data: previousImagePath, error } = await supabase.rpc(
    "update_restaurant_product_details",
    {
      p_product_id: id,
      p_restaurant_id: restaurantId,
      p_category_id: categoryId,
      p_name: name,
      p_description: description,
      p_price: price,
      p_image_path: nextImagePath,
      p_replace_image: nextImagePath !== null,
    }
  );
  if (error) {
    console.error("Unable to update product details.", error);
    await removeProductImage(supabase, nextImagePath);
    if (error.code === "23505") {
      return fail("A product with this name already exists in this restaurant.");
    }
    return fail("The product details could not be updated.");
  }
  if (nextImagePath) {
    await removeProductImage(supabase, previousImagePath);
  }
  revalidateAdmin();
  revalidatePath(`/restaurant/${restaurantId}/catalog`);
  return { success: true };
}

export async function deleteProduct(
  formData: FormData
): Promise<AdminActionResult> {
  const id = value(formData, "id");
  if (!UUID_PATTERN.test(id)) return fail("The product selection is invalid.");
  const { supabase, error: authorizationError } = await requireAdminForAction();
  if (authorizationError) return fail(authorizationError);
  const { data: product, error: productError } = await supabase
    .from("products")
    .select("image_path")
    .eq("id", id)
    .maybeSingle();
  if (productError) {
    console.error("Unable to load product image information before deletion.", productError);
    return fail("The product image could not be verified, so the product was not deleted.");
  }
  if (!product) return fail("The product could not be found.");
  const { data: deletedProduct, error } = await supabase
    .from("products")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();
  if (error) {
    console.error("Unable to delete product.", error);
    return fail("The product could not be deleted.");
  }
  if (!deletedProduct) return fail("The product could not be found.");
  await removeProductImage(supabase, product?.image_path ?? null);
  revalidateAdmin();
  return { success: true };
}
