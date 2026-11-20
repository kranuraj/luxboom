import { createClient } from "@/lib/supabase/client";
import type { Exchange } from "@/lib/types";

/**
 * ADR % for rows that don't carry it (before supabase/adr-columns.sql, or rows written before it):
 * the same value the GD and GD Breakout tabs show, from the stock's signal rows.
 */
export async function withSignalAdr<R extends { symbol: string; adrPct: number | null }>(exchange: Exchange, rows: R[]): Promise<R[]> {
  const missing = [...new Set(rows.filter((r) => r.adrPct === null).map((r) => r.symbol))];
  if (!missing.length) return rows;
  const adr = new Map<string, number>();
  const db = createClient();
  const chunks = Array.from({ length: Math.ceil(missing.length / 200) }, (_, i) => missing.slice(i * 200, i * 200 + 200));
  const pages = await Promise.all(
    chunks.map((symbols) =>
      db.from("signals").select("symbol, adr_pct, scanned_at").eq("exchange", exchange).in("symbol", symbols).not("adr_pct", "is", null).order("scanned_at", { ascending: false }),
    ),
  );
  for (const { data, error } of pages) {
    if (error) return rows;
    for (const r of (data ?? []) as { symbol: string; adr_pct: number | string }[]) if (!adr.has(r.symbol)) adr.set(r.symbol, Number(r.adr_pct));
  }
  return rows.map((r) => (r.adrPct === null && adr.has(r.symbol) ? { ...r, adrPct: adr.get(r.symbol)! } : r));
}
