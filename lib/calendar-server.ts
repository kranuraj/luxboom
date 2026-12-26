import "server-only";
import { unstable_cache } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { type Calendar, type CalendarRow, toCalendar } from "@/lib/calendar";
import { rtGate } from "@/lib/feeds-server";

// One read an hour for everyone, after the member's own read of the scan's time (the database allows
// members only). The row changes twice a day.
const cached = unstable_cache(
  async (): Promise<CalendarRow | null> => {
    const { createAdminClient } = await import("@/lib/supabase/admin");
    const db = createAdminClient() as unknown as SupabaseClient;
    const { data, error } = await db.from("market_calendar").select("as_of, results, ipos").eq("id", 1).maybeSingle();
    if (error) throw new Error(error.message); // not cached
    return data as CalendarRow | null;
  },
  ["market-calendar-v1"],
  { revalidate: 3600 },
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
