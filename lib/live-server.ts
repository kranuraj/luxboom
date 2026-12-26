import "server-only";
import { unstable_cache } from "next/cache";
import type { LiveQuotes } from "@/lib/live-shared";

// The time is read with the member's own session (the database allows members only); the prices
// themselves then come from the shared cache, read from the database once per refresh for everyone.
const cached = unstable_cache(
  async (asOf: string): Promise<LiveQuotes | null> => {
    const { createAdminClient } = await import("@/lib/supabase/admin");
    const { data, error } = await createAdminClient().from("live_prices").select("day, as_of, prices").eq("id", 1).maybeSingle();
    if (error) throw new Error(error.message);
    const row = data as { day: string; as_of: string; prices: LiveQuotes["prices"] } | null;
    // Replaced between the two reads: thrown, so it isn't kept under the wrong time.
    if (!row || row.as_of !== asOf) throw new Error("live prices just changed");
    // Four figures a stock is all the lists use; the value traded stays here (lib/gainers-server.ts).
    const prices = Object.fromEntries(Object.entries(row.prices).map(([s, q]) => [s, q.slice(0, 4) as LiveQuotes["prices"][string]]));
    return { day: row.day, asOf: row.as_of, prices };
  },
  ["live-prices-v1"],
  { revalidate: 86_400 },
);

/** Today's latest prices; `same` when the browser already has them; null when there are none. */
export async function livePrices(known: unknown): Promise<LiveQuotes | { same: true } | null> {
  const { isDemo } = await import("@/lib/config");
  if (isDemo) return null;
  const { createClient } = await import("@/lib/supabase/server");
  const { data, error } = await (await createClient()).from("live_prices").select("as_of").eq("id", 1).maybeSingle();
  const asOf = (data as { as_of?: string } | null)?.as_of;
  if (error || !asOf) return null;
  if (known === asOf) return { same: true };
  try {
    return await cached(asOf);
  } catch (e) {
    console.warn("live prices:", e instanceof Error ? e.message : e);
    return null;
  }
}
