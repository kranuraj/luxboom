import "server-only";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";

// Security log and rate limiting (supabase/security-log.sql). Both fail open: if the table isn't
// there yet or the database is unreachable, the action carries on and nothing is logged.

export type SecurityEvent =
  | "password_attempt"
  | "password_wrong"
  | "password_changed"
  | "terms_answer"
  | "admin_denied"
  | "admin_action"
  | "rate_limited"
  | "device_limit"
  | "signed_out_elsewhere"
  | "copy_attempt"
  | "devtools_open"
  | "screenshot_key"
  | "login_failed"
  | "login_ok"
  | "chart_view";

/** The visitor's IP: Vercel sets x-vercel-forwarded-for itself, so the browser can't supply it. */
export async function clientIp(): Promise<string | null> {
  const h = await headers();
  return (h.get("x-vercel-forwarded-for") ?? "").split(",")[0].trim() || (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || null;
}

export async function logEvent(event: SecurityEvent, who: { userId?: string | null; username?: string | null } = {}, detail?: string) {
  try {
    const { error } = await createAdminClient()
      .from("security_events")
      .insert({ event, user_id: who.userId ?? null, username: who.username ?? null, ip: await clientIp(), detail: detail?.slice(0, 300) ?? null });
    // Shows up in Vercel's runtime logs, so a broken security log never goes unnoticed.
    if (error) console.error(`security log: ${event} not saved: ${error.message}`);
  } catch (e) {
    console.error(`security log: ${event} not saved:`, e);
  }
}

/**
 * Allows at most `max` uses of `event` per user in `minutes`. Records this use when allowed; when
 * not, records a rate_limited event and returns false.
 */
export async function rateLimit(event: SecurityEvent, userId: string, max: number, minutes: number, username?: string | null) {
  try {
    const admin = createAdminClient();
    const since = new Date(Date.now() - minutes * 60_000).toISOString();
    const { count, error } = await admin
      .from("security_events")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("event", event)
      .gte("at", since);
    if (error) return true;
    if ((count ?? 0) >= max) {
      await logEvent("rate_limited", { userId, username }, `${event}: over ${max} in ${minutes} min`);
      return false;
    }
    await logEvent(event, { userId, username });
    return true;
  } catch {
    return true;
  }
}
