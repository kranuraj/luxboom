import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "@/lib/config";

/**
 * Full-access client for creating members and changing their login. Server-only, and only ever
 * used inside admin actions after the caller has been checked as an admin.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("Add SUPABASE_SERVICE_ROLE_KEY in Vercel to manage member logins.");
  return createClient(supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
