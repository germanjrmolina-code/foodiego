"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { getSupabaseConfig } from "./config";

let browserClient: SupabaseClient<Database> | undefined;

export function createClient() {
  if (browserClient) {
    return browserClient;
  }

  const config = getSupabaseConfig();
  if (!config) {
    throw new Error(
      "Supabase is not configured. Add the project URL and publishable key to .env.local."
    );
  }

  browserClient = createBrowserClient<Database>(
    config.url,
    config.publishableKey
  );
  return browserClient;
}
