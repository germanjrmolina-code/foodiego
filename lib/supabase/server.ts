import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { Database } from "@/lib/database.types";
import { getSupabaseConfig } from "./config";

export async function createClient(): Promise<SupabaseClient<Database>> {
  const config = getSupabaseConfig();
  if (!config) {
    throw new Error(
      "Supabase is not configured. Add the project URL and publishable key to .env.local."
    );
  }

  const cookieStore = await cookies();

  return createServerClient<Database>(
    config.url,
    config.publishableKey,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch (error) {
            console.error(
              "Unable to update Supabase session cookies in this server context; proxy.ts handles refresh cookies.",
              error
            );
          }
        },
      },
    }
  );
}
