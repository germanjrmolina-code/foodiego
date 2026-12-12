import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const next = request.nextUrl.searchParams.get("next");
  if (!code) {
    const errorDestination =
      next === "/reset-password"
        ? "/forgot-password?error=invalid-link"
        : "/login?error=confirmation";
    return NextResponse.redirect(new URL(errorDestination, request.url));
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    console.error("Unable to exchange the FoodieGo email confirmation code.", error);
    const errorDestination =
      next === "/reset-password"
        ? "/forgot-password?error=invalid-link"
        : "/login?error=confirmation";
    return NextResponse.redirect(new URL(errorDestination, request.url));
  }

  if (next === "/reset-password") {
    return NextResponse.redirect(new URL("/reset-password", request.url));
  }

  return NextResponse.redirect(new URL("/profile", request.url));
}
