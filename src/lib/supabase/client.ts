import { createBrowserClient } from "@supabase/ssr";
import { getClientEnv } from "@/lib/env";

/** Create a Supabase browser client using validated public environment variables. */
export function createSupabaseBrowserClient() {
  const { NEXT_PUBLIC_SUPABASE_URL, supabasePublicKey } = getClientEnv();
  return createBrowserClient(NEXT_PUBLIC_SUPABASE_URL, supabasePublicKey);
}

export const createClient = createSupabaseBrowserClient;
