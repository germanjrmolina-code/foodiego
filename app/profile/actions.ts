"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

type ProfileActionResult =
  | { success: true; message: string }
  | { success: false; message: string };

export async function updateCustomerProfile(formData: FormData): Promise<ProfileActionResult> {
  const fullName = String(formData.get("full_name") ?? "").trim().slice(0, 160);
  const phone = String(formData.get("phone") ?? "").trim().slice(0, 32);

  if (!fullName) {
    return { success: false, message: "Enter your full name." };
  }
  if (!phone) {
    return { success: false, message: "Enter your phone number." };
  }
  if (!/^[+\d][\d\s()-]{6,31}$/.test(phone)) {
    return { success: false, message: "Enter a valid phone number." };
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      success: false,
      message: "Your session could not be verified. Please sign in again.",
    };
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .update({ full_name: fullName, phone })
    .eq("id", user.id)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Unable to update the signed-in customer's profile.", error);
    return {
      success: false,
      message: "Your profile could not be saved. Please try again.",
    };
  }
  if (!profile) {
    return {
      success: false,
      message: "Your customer profile is not available yet. Please refresh and try again.",
    };
  }

  revalidatePath("/profile");
  revalidatePath("/checkout");
  return { success: true, message: "Your profile was saved successfully." };
}
