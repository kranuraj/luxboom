// The screener's mini charts: the last few months of candles and LuxBoom's finished marks only.
import type { ChartPayload, Num } from "./payload";

/** What a mini chart needs from the chart's data: candles and LuxBoom only. */
export type MiniSource = Pick<ChartPayload, "exchange" | "symbol" | "candles"> & { boom: Pick<ChartPayload["boom"], "ema" | "greenDots" | "redDots" | "breakouts" | "volKey"> };

export const MINI_BARS = 120;
/** Stocks per request (one access check, one count towards the hourly chart limit). */
export const MINI_BATCH = 12;

export interface MiniChart {
  exchange: string;
  symbol: string;
  /** Oldest first: open, high, low, close per bar. */
  o: number[];
  h: number[];
  l: number[];
  c: number[];
  ema: [Num[], Num[], Num[], Num[]];
  /** [bar, dark, y]. */
  green: [number, boolean, number][];
  red: [number, boolean, number][];
  /** [bar, y]. */
  breakouts: [number, number][];
  /** LuxBoom's volume colour per bar ("Hu", "Nd"…; "" = plain up / down), as on the chart. */
  vol: string[];
}

const r = (v: number) => Math.round(v * 100) / 100;

export function toMini(p: MiniSource, bars = MINI_BARS): MiniChart {
  const n = p.candles.close.length;
  const from = Math.max(0, n - bars);
  const cut = (a: number[]) => a.slice(from).map(r);
  const cutN = (a: Num[]) => a.slice(from).map((v) => (v == null ? null : r(v)));
  const keep = (i: number) => i >= from;
  return {
    exchange: p.exchange,
    symbol: p.symbol,
    o: cut(p.candles.open),
    h: cut(p.candles.high),
    l: cut(p.candles.low),
    c: cut(p.candles.close),
    ema: p.boom.ema.map(cutN) as MiniChart["ema"],
    green: p.boom.greenDots.filter(([i]) => keep(i)).map(([i, d, y]) => [i - from, d, r(y)]),
    red: p.boom.redDots.filter(([i]) => keep(i)).map(([i, d, y]) => [i - from, d, r(y)]),
    breakouts: p.boom.breakouts.filter(([i]) => keep(i)).map(([i, , y]) => [i - from, r(y)]),
    vol: p.boom.volKey.slice(from),
  };
}
