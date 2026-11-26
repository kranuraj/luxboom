import "server-only";
import type { Candles } from "./types";

// Anchored VWAP: the volume-weighted average price paid since a chosen bar, from the typical price
// (high + low + close) / 3 of every bar since then. Anchored to LuxBoom's own events (the latest
// GD Breakout and Green Dot) and to the latest swing high and low, it shows whether the buyers since
// that moment are in profit (price above the line) or underwater (below it).

export type AvwapKind = "breakout" | "dot" | "high" | "low";
/** [anchor bar, values from that bar to the last one]. */
export type AvwapLine = { kind: AvwapKind; from: number; values: number[] };

const SWING = 10;

function line(c: Candles, from: number): number[] {
  const out: number[] = [];
  let pv = 0;
  let v = 0;
  for (let i = from; i < c.close.length; i++) {
    const vol = Number.isFinite(c.volume[i]) && c.volume[i] > 0 ? c.volume[i] : 0;
    const tp = (c.high[i] + c.low[i] + c.close[i]) / 3;
    pv += tp * vol;
    v += vol;
    out.push(v > 0 ? pv / v : tp);
  }
  return out;
}

/** The latest confirmed swing high or low (no higher high / lower low SWING bars either side). */
function lastSwing(c: Candles, high: boolean): number {
  const n = c.close.length;
  for (let i = n - 1 - SWING; i >= SWING; i--) {
    let ok = true;
    for (let k = i - SWING; k <= i + SWING && ok; k++) {
      if (k === i) continue;
      if (high ? c.high[k] > c.high[i] || (k < i && c.high[k] === c.high[i]) : c.low[k] < c.low[i] || (k < i && c.low[k] === c.low[i])) ok = false;
    }
    if (ok) return i;
  }
  return -1;
}

export function avwap(c: Candles, breakouts: number[], dots: number[]): AvwapLine[] {
  const out: AvwapLine[] = [];
  const add = (kind: AvwapKind, from: number) => {
    if (from >= 0 && from < c.close.length) out.push({ kind, from, values: line(c, from) });
  };
  add("breakout", breakouts.length ? breakouts[breakouts.length - 1] : -1);
  add("dot", dots.length ? dots[dots.length - 1] : -1);
  add("high", lastSwing(c, true));
  add("low", lastSwing(c, false));
  return out;
}
