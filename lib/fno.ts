"use client";

import { createClient } from "@/lib/supabase/client";

// NSE stocks with futures & options, kept current by the scanner (fno_stocks). Loaded once per tab.
let cached: { list: Promise<Set<string>>; at: number } | null = null;
const FRESH_MS = 30 * 60 * 1000;

// Demo mode: a fixed set of well-known F&O stocks.
const DEMO_FNO = [
  "RELIANCE", "TCS", "INFY", "HDFCBANK", "ICICIBANK", "SBIN", "AXISBANK", "KOTAKBANK", "LT", "ITC",
  "BHARTIARTL", "HCLTECH", "WIPRO", "TECHM", "PERSISTENT", "COFORGE", "APOLLOHOSP", "DIVISLAB", "SUNPHARMA", "CIPLA",
  "DRREDDY", "LUPIN", "GAIL", "ONGC", "BPCL", "IOC", "MUTHOOTFIN", "BAJFINANCE", "TATASTEEL", "JSWSTEEL",
  "HINDALCO", "MARUTI", "M&M", "EICHERMOT", "HAL", "BEL", "DLF", "TITAN", "TRENT", "POLYCAB",
  "DIXON", "GLENMARK", "ETERNAL", "IRCTC", "PFC", "RECLTD", "NTPC", "POWERGRID", "TATAPOWER", "ADANIPORTS",
];

export function loadFno(demo: boolean): Promise<Set<string>> {
  if (demo) return Promise.resolve(new Set(DEMO_FNO));
  if (!cached || Date.now() - cached.at > FRESH_MS) {
    const list = (async () => {
      const supabase = createClient();
      const { data, error } = await supabase.from("fno_stocks").select("symbol").limit(1000);
      if (error) throw error;
      const set = new Set((data ?? []).map((r: { symbol: string }) => r.symbol));
      // An empty list means the scan hasn't stored it yet: don't keep it, ask again next time.
      if (set.size === 0) cached = null;
      return set;
    })().catch((e) => {
      cached = null;
      throw e;
    });
    cached = { list, at: Date.now() };
  }
  return cached.list;
}
