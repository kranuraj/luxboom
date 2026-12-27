import "server-only";
import { unstable_cache } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { type Calendar, type CalendarRow, toCalendar } from "@/lib/calendar";
import type { IpoScore } from "@/lib/ipo";
import { rtGate } from "@/lib/feeds-server";

// One read a quarter of an hour for everyone, after the member's own read of the scan's time (the database allows
// members only). The row changes a few times a day.
const cached = unstable_cache(
  async (): Promise<CalendarRow | null> => {
    const { createAdminClient } = await import("@/lib/supabase/admin");
    const db = createAdminClient() as unknown as SupabaseClient;
    const { data, error } = await db.from("market_calendar").select("as_of, results, ipos").eq("id", 1).maybeSingle();
    if (error) throw new Error(error.message); // not cached
    return data as CalendarRow | null;
  },
  ["market-calendar-v1"],
  { revalidate: 900 },
);

/** Results days and IPOs ahead on NSE; null when they can't be said. */
export async function marketCalendar(): Promise<Calendar | null> {
  const { isDemo } = await import("@/lib/config");
  if (isDemo || !(await rtGate("NSE"))) return null;
  try {
    const row = await cached();
    return row && toCalendar(row);
  } catch (e) {
    console.warn("market calendar:", e instanceof Error ? e.message : e);
    return null;
  }
}

/** An IPO's demand score, for admins only; null for everyone else, and when there is nothing to say. */
export async function ipoScore(symbol: unknown): Promise<IpoScore | null> {
  const { isDemo } = await import("@/lib/config");
  if (isDemo || typeof symbol !== "string") return null;
  const { chartAdmin } = await import("@/lib/chart/build");
  if (!(await chartAdmin())) return null;
  try {
    const row = await cached();
    const ipo = row?.ipos.find((i) => i.s === symbol);
    if (!row || !ipo) return null;
    const { scoreOf } = await import("@/lib/ipo-score");
    return scoreOf(ipo, row.as_of);
  } catch (e) {
    console.warn("ipo score:", e instanceof Error ? e.message : e);
    return null;
  }
}
