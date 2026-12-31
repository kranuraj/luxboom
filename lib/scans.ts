// The Scan tab's stocks, and the "In many scans" list made from them.
export type Hit = {
  symbol: string;
  exchange: string;
  info: { close?: number; chg?: number | null; t?: number; depths?: number[]; pivot?: number; dry?: number; weeks?: number; vol?: number; base?: number; high52?: number; rs?: number; st?: boolean; rsi?: number; r70?: boolean; days?: number; volb?: boolean; dist?: number; level?: Level; gap?: number; range?: number; under?: number | null; to?: number; tight?: number; rise?: number; now?: number; usual?: number; width?: number; rank?: number; qg?: number; yg?: number; since?: number | null; state?: "new" | "open" | "stopped" | "below50"; up?: boolean; mom?: number | null };
  /** "In many scans": the scans the stock is in, in the picker's order. */
  scans?: { id: number; name: string }[];
};
/** Highest volume + gap up: how far back the volume is the highest. */
export type Level = "ever" | "year" | "quarter";

/** A scan's stocks in order: Tight leaders, the tightest first; 3 weeks tight, the nearest to its three-week high; Double bottom, the newest; gap ups and the daily patterns, today's
 *  first; then, and in every other scan, the biggest move. */
export function inOrder(a: Hit, b: Hit): number {
  if (a.info.to != null && b.info.to != null) return a.info.to - b.info.to || a.symbol.localeCompare(b.symbol);
  if (a.info.width != null && b.info.width != null) return a.info.width - b.info.width || a.symbol.localeCompare(b.symbol);
  if (a.info.state && b.info.state) return (a.info.days ?? 0) - (b.info.days ?? 0) || (b.info.rank ?? 0) - (a.info.rank ?? 0) || a.symbol.localeCompare(b.symbol);
  if (a.info.rank != null && b.info.rank != null) return b.info.rank - a.info.rank || a.symbol.localeCompare(b.symbol);
  const dated = a.info.level || a.info.range != null;
  return (dated ? (a.info.days ?? 0) - (b.info.days ?? 0) : 0) || (b.info.chg ?? -Infinity) - (a.info.chg ?? -Infinity);
}

/** The picker's extra entry: stocks that are in two or more scans at once. */
export const MANY = -1;

/** Stocks in two or more of the scans: the most scans first, then the biggest move. */
export function inManyScans(hits: (Hit & { screener_id: number })[], scans: { id: number; name: string }[]): Hit[] {
  const order = new Map(scans.map((s, i) => [s.id, i]));
  const by = new Map<string, Hit & { scans: { id: number; name: string }[] }>();
  for (const { screener_id, symbol, exchange, info } of [...hits].sort((a, b) => (order.get(a.screener_id) ?? 0) - (order.get(b.screener_id) ?? 0))) {
    const at = order.get(screener_id);
    if (at === undefined) continue;
    const key = `${exchange}:${symbol}`;
    const one = by.get(key) ?? { symbol, exchange, info: {}, scans: [] };
    if (one.scans.some((s) => s.id === screener_id)) continue;
    // Only what every scan says about the stock itself, not one scan's own readings.
    const { close, chg, st, r70 } = info;
    one.info = { close: one.info.close ?? close, chg: one.info.chg ?? chg, st: one.info.st || st, r70: one.info.r70 || r70 };
    one.scans.push({ id: screener_id, name: scans[at].name });
    by.set(key, one);
  }
  return [...by.values()]
    .filter((h) => h.scans.length > 1)
    .sort((a, b) => b.scans.length - a.scans.length || (b.info.chg ?? -Infinity) - (a.info.chg ?? -Infinity) || a.symbol.localeCompare(b.symbol));
}
