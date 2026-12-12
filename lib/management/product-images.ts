import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

export const PRODUCT_IMAGE_MAX_BYTES = 10 * 1024 * 1024;
export const PRODUCT_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
] as const;

export type ProductImageValidation =
  | { success: true; file: File }
  | { success: false; message: string };

export function validateProductImage(file: unknown): ProductImageValidation {
  if (!(file instanceof File)) {
    return { success: false, message: "Choose a valid image file." };
  }
  if (!PRODUCT_IMAGE_TYPES.includes(file.type as (typeof PRODUCT_IMAGE_TYPES)[number])) {
    return { success: false, message: "The image must be JPEG, PNG, WebP, or AVIF." };
  }
  if (file.size <= 0) {
    return { success: false, message: "The selected image is empty." };
  }
  if (file.size > PRODUCT_IMAGE_MAX_BYTES) {
    return { success: false, message: "The image must be 10 MB or smaller." };
  }
  return { success: true, file };
}

function extensionForType(type: string) {
  return type === "image/jpeg"
    ? "jpg"
    : type === "image/png"
      ? "png"
      : type === "image/webp"
        ? "webp"
        : "avif";
}

export async function uploadProductImage(
  supabase: SupabaseClient<Database>,
  restaurantId: string,
  file: File
) {
  const path = `${restaurantId}/products/${crypto.randomUUID()}.${extensionForType(file.type)}`;
  const { error } = await supabase.storage
    .from("product-images")
    .upload(path, file, { contentType: file.type, upsert: false });

  if (error) {
    console.error("Unable to upload product image.", error);
    return { success: false as const, message: "The product image could not be uploaded." };
  }
  return { success: true as const, path };
}

export async function removeProductImage(
  supabase: SupabaseClient<Database>,
  path: string | null
) {
  if (!path) return;
  const { error } = await supabase.storage.from("product-images").remove([path]);
  if (error) {
    console.error("Unable to remove an orphaned product image.", error);
  }
}
