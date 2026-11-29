import "server-only";

// The sums behind three drawing tools, as on TradingView: Anchored VWAP (from a chosen bar to the
// latest), and the Fixed range / Anchored volume profile (volume by price between two bars, or from a
// bar to the latest). The browser sends the candles it already shows; only results go back.

export type Bars = { open: number[]; high: number[]; low: number[]; close: number[]; volume: number[] };

/** VWAP of hlc3 from the first bar, with ±1, 2 and 3 standard deviation bands (volume-weighted). */
export function anchoredVwap(b: Bars): { vwap: number[]; sd: number[] } {
  const vwap: number[] = [];
  const sd: number[] = [];
  let pv = 0;
  let vol = 0;
  let p2v = 0;
  for (let i = 0; i < b.close.length; i++) {
    const tp = (b.high[i] + b.low[i] + b.close[i]) / 3;
    const v = Math.max(0, b.volume[i] || 0);
    pv += tp * v;
    p2v += tp * tp * v;
    vol += v;
    const m = vol > 0 ? pv / vol : tp;
    vwap.push(m);
    sd.push(vol > 0 ? Math.sqrt(Math.max(0, p2v / vol - m * m)) : 0);
  }
  return { vwap, sd };
}

export type Profile = {
  /** Price of the bottom of the lowest row, and each row's height. */
  low: number;
  step: number;
  up: number[];
  down: number[];
  /** Point of control (the busiest row) and the value area's rows (70% of the volume around it). */
  poc: number;
  vaLow: number;
  vaHigh: number;
};

/**
 * Volume by price: each bar's volume is shared across the rows its low–high covers (by how much of
 * each row it covers), as up volume when it closed at or above its open, down volume otherwise.
 */
export function volumeProfile(b: Bars, rows = 24, valueArea = 0.7): Profile | null {
  const n = b.close.length;
  if (!n) return null;
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < n; i++) {
    lo = Math.min(lo, b.low[i]);
    hi = Math.max(hi, b.high[i]);
  }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return null;
  if (hi === lo) hi = lo + Math.abs(lo) * 0.001 + 1e-9;
  const step = (hi - lo) / rows;
  const up = new Array<number>(rows).fill(0);
  const down = new Array<number>(rows).fill(0);
  const row = (p: number) => Math.min(rows - 1, Math.max(0, Math.floor((p - lo) / step)));
  for (let i = 0; i < n; i++) {
    const v = Math.max(0, b.volume[i] || 0);
    if (!v) continue;
    const side = b.close[i] >= b.open[i] ? up : down;
    const l = b.low[i];
    const h = b.high[i];
    if (h <= l) {
      side[row(l)] += v;
      continue;
    }
    for (let r = row(l); r <= row(h); r++) {
      const a = Math.max(l, lo + r * step);
      const z = Math.min(h, lo + (r + 1) * step);
      if (z > a) side[r] += (v * (z - a)) / (h - l);
    }
  }
  const total = up.map((u, r) => u + down[r]);
  let poc = 0;
  for (let r = 1; r < rows; r++) if (total[r] > total[poc]) poc = r;
  // Value area: from the POC, add the busier neighbour (above or below) until it holds 70%.
  const all = total.reduce((s, v) => s + v, 0);
  let vaLow = poc;
  let vaHigh = poc;
  let inVa = total[poc];
  while (inVa < all * valueArea && (vaLow > 0 || vaHigh < rows - 1)) {
    const below = vaLow > 0 ? total[vaLow - 1] : -1;
    const above = vaHigh < rows - 1 ? total[vaHigh + 1] : -1;
    if (above >= below) inVa += total[++vaHigh];
    else inVa += total[--vaLow];
  }
  return { low: lo, step, up, down, poc, vaLow, vaHigh };
}
