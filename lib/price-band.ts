"use client";

import { createClient } from "@/lib/supabase/client";

// A stock's NSE circuit band in % (kept by the scanner in price_bands), or null: F&O / no band / BSE.
const cache = new Map<string, Promise<number | null>>();

export function loadBand(demo: boolean, exchange: string, symbol: string): Promise<number | null> {
  if (exchange !== "NSE") return Promise.resolve(null);
  if (demo) return Promise.resolve(10);
  let p = cache.get(symbol);
  if (!p) {
    p = (async () => {
      const { data, error } = await createClient().from("price_bands").select("band").eq("symbol", symbol).maybeSingle();
      if (error) return null;
      return data ? Number(data.band) : null;
    })();
    cache.set(symbol, p);
  }
  return p;
}
