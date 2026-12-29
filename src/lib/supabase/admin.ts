import { requireDatabaseTarget } from "./target";
import "server-only";
import { createClient } from "@supabase/supabase-js";

export function getSupabaseAdminClient() {
  const { url, serviceRoleKey } = requireDatabaseTarget();

  if (!url || url.trim().length === 0) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL");
  }

  if (!serviceRoleKey || serviceRoleKey.trim().length === 0) {
    throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");
  }

  return createClient(url, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });
}

