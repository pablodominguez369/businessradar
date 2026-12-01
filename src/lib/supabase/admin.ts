import "server-only";

import { createClient } from "@supabase/supabase-js";

import { publicEnv } from "@/lib/env";
import type { Database } from "@/lib/supabase/database.types";

/**
 * Privileged client that BYPASSES Row Level Security.
 * Only use it in Route Handlers / Server Actions after checking the caller's role,
 * and only for operations RLS cannot express (inviting users, changing roles, rescoring).
 */
export function createAdminClient() {
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!secretKey) {
    throw new Error("Missing environment variable: SUPABASE_SECRET_KEY");
  }
  return createClient<Database>(publicEnv.supabaseUrl, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
