import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/**
 * True only when both Supabase env vars are set to real-looking values.
 * The placeholder values in .env.example deliberately fail this check,
 * so a fresh checkout shows the setup message instead of crashing.
 */
export function isSupabaseConfigured(): boolean {
  return (
    typeof supabaseUrl === "string" &&
    supabaseUrl.startsWith("https://") &&
    !supabaseUrl.includes("your-project-ref") &&
    typeof supabaseAnonKey === "string" &&
    supabaseAnonKey.length > 0 &&
    supabaseAnonKey !== "your-anon-public-key-here"
  );
}

/**
 * The shared browser Supabase client, or null when the app is not
 * configured yet. Callers must check `isSupabaseConfigured()` /
 * `getSupabase()` returning null and render <SetupNotice /> instead of
 * calling the client. Never throw here — an unconfigured app must still
 * render its setup message.
 */
let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!client) {
    client = createClient(supabaseUrl as string, supabaseAnonKey as string, {
      auth: {
        // Supabase Auth issues short-lived access tokens (default 1h) and
        // refreshes them automatically. The old Mumble stored a
        // non-expiring JWT; a leaked token there stayed valid forever.
        // Here a stolen token expires quickly and refresh tokens can be
        // revoked from the Supabase dashboard.
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return client;
}
