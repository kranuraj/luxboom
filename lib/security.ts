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
  | "chart_view"
  /** Ten chart opens in one row (chartLimit). */
  | "chart_views_10";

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

// ── Hourly chart limit, light on the database ──
//
// A row per chart open made the security log grow with every view and cost a count and an insert each
// time. Now each server keeps a member's count for up to a minute, writes one row per ten opens
// ("chart_views_10"), and reads the database again only once a minute per member. Older single
// "chart_view" rows from the last hour still count. A server that stops loses at most nine unwritten
// opens, which only makes the limit slightly kinder.
const CHART_BLOCK = 10;
const CHART_RECHECK_MS = 60_000;
const chartCounts = new Map<string, { at: number; used: number; pending: number; warned: number }>();

export async function chartLimit(userId: string, max: number): Promise<boolean> {
  try {
    const now = Date.now();
    let e = chartCounts.get(userId);
    if (!e || now - e.at > CHART_RECHECK_MS) {
      const admin = createAdminClient();
      const since = new Date(now - 60 * 60_000).toISOString();
      const count = (event: SecurityEvent) =>
        admin.from("security_events").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("event", event).gte("at", since);
      const [single, blocks] = await Promise.all([count("chart_view"), count("chart_views_10")]);
      if (single.error || blocks.error) return true;
      e = { at: now, used: (single.count ?? 0) + CHART_BLOCK * (blocks.count ?? 0), pending: e?.pending ?? 0, warned: e?.warned ?? 0 };
      chartCounts.set(userId, e);
      if (chartCounts.size > 5000) chartCounts.delete(chartCounts.keys().next().value as string);
    }
    if (e.used + e.pending >= max) {
      // Logged at most once a minute per member, not on every refused open.
      if (now - e.warned > CHART_RECHECK_MS) {
        e.warned = now;
        await logEvent("rate_limited", { userId }, `chart_view: over ${max} in 60 min`);
      }
      return false;
    }
    e.pending++;
    if (e.pending >= CHART_BLOCK) {
      e.pending -= CHART_BLOCK;
      e.used += CHART_BLOCK;
      await logEvent("chart_views_10", { userId });
    }
    return true;
  } catch {
    return true;
  }
}
