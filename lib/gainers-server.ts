import "server-only";
import { unstable_cache } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { rtGate } from "@/lib/feeds-server";
import { type Gainers, pickGainers, type RawQuote, type ScanStock } from "@/lib/gainers";

// Worked out once per scan and per 15-minute price for everyone, after the member's own read of the scan's
// time (the database allows members only). Nothing new is stored: the scan's readings, the latest prices
// and the price bands are all there already.
const n = (v: unknown) => (v == null || !Number.isFinite(Number(v)) ? null : Number(v));

const cached = unstable_cache(
  async (day: string | null, scannedAt: string, liveAt: string | null): Promise<Gainers | null> => {
    const { createAdminClient } = await import("@/lib/supabase/admin");
    const db = createAdminClient() as unknown as SupabaseClient;
    const pages = (table: string, columns: string, narrow = (q: ReturnType<ReturnType<SupabaseClient["from"]>["select"]>) => q) =>
      Promise.all([0, 1, 2, 3].map((i) => narrow(db.from(table).select(columns)).order("symbol").range(i * 1000, i * 1000 + 999))).then((all) => {
        const bad = all.find((p) => p.error);
        if (bad) throw new Error(bad.error!.message); // not cached
        return all.flatMap((p) => (p.data ?? []) as unknown as Record<string, unknown>[]);
      });
    const [stocks, bands, live] = await Promise.all([
      day ? pages("rs_daily", "symbol, name, close, day_change, rvol, from_high52", (q) => q.eq("exchange", "NSE").eq("day", day)) : [],
      pages("price_bands", "symbol, band").catch(() => []), // only the "at its limit" word needs them
      liveAt ? db.from("live_prices").select("day, as_of, prices").eq("id", 1).maybeSingle() : null,
    ]);
    if (live?.error) throw new Error(live.error.message);
    const row = live?.data as { day: string; as_of: string; prices: Record<string, RawQuote> } | null | undefined;
    if (liveAt && row?.as_of !== liveAt) throw new Error("live prices just changed");
    const list: ScanStock[] = stocks.map((r) => ({ symbol: String(r.symbol), name: r.name ? String(r.name) : null, close: n(r.close), change: n(r.day_change), rvol: n(r.rvol), fromHigh: n(r.from_high52) }));
    return pickGainers(day ? { day, at: scannedAt, stocks: list } : null, row ? { day: row.day, at: row.as_of, prices: row.prices } : null, Object.fromEntries(bands.map((b) => [String(b.symbol), Number(b.band)])));
  },
  ["top-gainers-v1"],
  { revalidate: 86_400 },
);

/** NSE's top gainers of the latest session; null when they can't be said. */
export async function topGainers(): Promise<Gainers | null> {
  const { isDemo } = await import("@/lib/config");
  if (isDemo || !(await rtGate("NSE"))) return null;
  try {
    const { createAdminClient } = await import("@/lib/supabase/admin");
    const db = createAdminClient();
    const [meta, live] = await Promise.all([
      db.from("rs_meta").select("updated_at, as_of").eq("exchange", "NSE").maybeSingle(),
      db.from("live_prices").select("as_of").eq("id", 1).maybeSingle(),
    ]);
    const m = meta.data as { updated_at: string; as_of: string | null } | null;
    if (!m?.as_of) return null;
    return await cached(m.as_of, m.updated_at, (live.data as { as_of: string } | null)?.as_of ?? null);
  } catch (e) {
    console.warn("top gainers:", e instanceof Error ? e.message : e);
    return null;
  }
}
