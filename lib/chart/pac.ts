import "server-only";
import type { Candles } from "./types";

// Price action (market structure), worked out on the server like the other indicators. Our own
// implementation of the common price-action ideas:
//  * swing points: a high (low) with no higher (lower) high within `len` bars on either side;
//  * a close through the last swing point is a break of structure: BOS when it goes with the trend,
//    CHoCH (change of character) when it goes against it and turns the trend;
//  * the order block of a break is the opposite-coloured extreme candle between the swing point and the
//    break (the last place large orders likely sat); it stays until price closes through it;
//  * equal highs / lows: two small swing points within a fraction of the average range (resting
//    liquidity); premium / discount: where price sits in the latest swing range;
//  * fair value gaps: a three-candle gap not yet filled.

export type PacBreak = [from: number, to: number, price: number, choch: boolean, up: boolean];
export type PacZone = [from: number, top: number, bottom: number, up: boolean];
/** An order block with its volume (the block's candle and the two after it) and the share of that
 *  volume on up candles (buying), in %. */
export type PacOb = [from: number, top: number, bottom: number, up: boolean, volume: number, buyPct: number];
export type PacEqual = [from: number, to: number, price: number, high: boolean];

export interface Pac {
  /** Swing (long) and internal (short) structure breaks. */
  swing: PacBreak[];
  internal: PacBreak[];
  /** Order blocks still in play (not closed through), newest last. */
  swingOb: PacOb[];
  internalOb: PacOb[];
  equal: PacEqual[];
  /** The latest swing range, for premium / equilibrium / discount, from its first bar. */
  range: { from: number; top: number; bottom: number } | null;
  /** The latest swing high and low, and which one the trend says is strong. */
  extremes: { high: [number, number]; low: [number, number]; trendUp: boolean } | null;
  /** Fair value gaps not yet filled. */
  fvg: PacZone[];
  /** Swing points named against the one before: [bar, price, "HH" | "LH" | "HL" | "LL"]. */
  points: [number, number, "HH" | "LH" | "HL" | "LL"][];
}

export const PAC_SWING = 50;
export const PAC_INTERNAL = 5;
const EQ_LEN = 3;
const EQ_THRESHOLD = 0.1;
/** Only the latest few order blocks are shown, so the chart stays clean. */
const KEEP_OB = 3;
/** Candles wider than this many average ranges are left out when picking an order block's candle
 *  (a news spike makes a poor zone); gaps wider than it aren't fair value gaps. */
const WIDE = 2;
const KEEP_EQ = 6;
const KEEP_FVG = 8;

function atr(c: Candles, len = 200): number[] {
  const out: number[] = [];
  let sum = 0;
  for (let i = 0; i < c.close.length; i++) {
    const tr = i === 0 ? c.high[i] - c.low[i] : Math.max(c.high[i] - c.low[i], Math.abs(c.high[i] - c.close[i - 1]), Math.abs(c.low[i] - c.close[i - 1]));
    // The average so far for the first bars, then Wilder's smoothing.
    sum += tr;
    out.push(i < len ? sum / (i + 1) : out[i - 1] + (tr - out[i - 1]) / len);
  }
  return out;
}

/** Bar indexes of swing highs and lows of `len`, with the bar at which each becomes known. */
function pivots(c: Candles, len: number) {
  const highs: { at: number; known: number }[] = [];
  const lows: { at: number; known: number }[] = [];
  const n = c.close.length;
  for (let i = len; i < n - len; i++) {
    let hi = true;
    let lo = true;
    for (let k = i - len; k <= i + len && (hi || lo); k++) {
      if (k === i) continue;
      if (c.high[k] >= c.high[i]) hi = false;
      if (c.low[k] <= c.low[i]) lo = false;
    }
    if (hi) highs.push({ at: i, known: i + len });
    if (lo) lows.push({ at: i, known: i + len });
  }
  return { highs, lows };
}

function structure(c: Candles, len: number, range: number[], skip?: { highs: Set<number>; lows: Set<number> }) {
  const calm = (j: number) => c.high[j] - c.low[j] < WIDE * range[j];
  const volumeOf = (k: number, up: boolean): [number, number] => {
    let v = 0;
    let buy = 0;
    for (let j = k; j < Math.min(k + 3, c.close.length); j++) {
      const vol = Number.isFinite(c.volume[j]) ? c.volume[j] : 0;
      v += vol;
      if (c.close[j] >= c.open[j]) buy += vol;
    }
    void up;
    return [v, v > 0 ? Math.round((buy / v) * 100) : 50];
  };
  const n = c.close.length;
  const { highs, lows } = pivots(c, len);
  const breaks: PacBreak[] = [];
  const obs: (PacOb & { live: boolean })[] = [];
  let hi: { at: number; price: number; done: boolean } | null = null;
  let lo: { at: number; price: number; done: boolean } | null = null;
  let trend = 0;
  let h = 0;
  let l = 0;
  for (let t = 0; t < n; t++) {
    while (h < highs.length && highs[h].known <= t) {
      const p = highs[h++];
      hi = { at: p.at, price: c.high[p.at], done: false };
    }
    while (l < lows.length && lows[l].known <= t) {
      const p = lows[l++];
      lo = { at: p.at, price: c.low[p.at], done: false };
    }
    // Order blocks closed through are spent.
    for (const ob of obs) {
      if (!ob.live) continue;
      if (ob[3] ? c.close[t] < ob[2] : c.close[t] > ob[1]) ob.live = false;
    }
    if (hi && !hi.done && c.close[t] > hi.price && !(skip?.highs.has(hi.at))) {
      hi.done = true;
      breaks.push([hi.at, t, hi.price, trend === -1, true]);
      trend = 1;
      // Bullish order block: the lowest candle between the swing high and the break.
      let k = -1;
      for (let j = hi.at; j < t; j++) if (calm(j) && (k < 0 || c.low[j] < c.low[k])) k = j;
      if (k < 0) for (let j = hi.at; j < t; j++) if (k < 0 || c.low[j] < c.low[k]) k = j;
      if (k >= 0) obs.push(Object.assign([k, c.high[k], c.low[k], true, ...volumeOf(k, true)] as PacOb, { live: true }));
    } else if (hi && !hi.done && c.close[t] > hi.price) hi.done = true;
    if (lo && !lo.done && c.close[t] < lo.price && !(skip?.lows.has(lo.at))) {
      lo.done = true;
      breaks.push([lo.at, t, lo.price, trend === 1, false]);
      trend = -1;
      let k = -1;
      for (let j = lo.at; j < t; j++) if (calm(j) && (k < 0 || c.high[j] > c.high[k])) k = j;
      if (k < 0) for (let j = lo.at; j < t; j++) if (k < 0 || c.high[j] > c.high[k]) k = j;
      if (k >= 0) obs.push(Object.assign([k, c.high[k], c.low[k], false, ...volumeOf(k, false)] as PacOb, { live: true }));
    } else if (lo && !lo.done && c.close[t] < lo.price) lo.done = true;
  }
  // The latest few still in play on each side (bullish below price, bearish above).
  const live = obs.filter((o) => o.live).map((o) => [o[0], o[1], o[2], o[3], o[4], o[5]] as PacOb);
  const keep = [...live.filter((o) => o[3]).slice(-KEEP_OB), ...live.filter((o) => !o[3]).slice(-KEEP_OB)].sort((a, b) => a[0] - b[0]);
  return { breaks, obs: keep, trend, highs, lows };
}

export function pac(c: Candles): Pac | null {
  const n = c.close.length;
  if (n < 30) return null;
  const range = atr(c);
  const swing = structure(c, Math.min(PAC_SWING, Math.floor(n / 4)), range);
  // Internal breaks at the same swing point as a swing break are left to the swing one.
  const skip = { highs: new Set(swing.highs.map((p) => p.at)), lows: new Set(swing.lows.map((p) => p.at)) };
  const internal = structure(c, PAC_INTERNAL, range, skip);

  // Equal highs / lows.
  const small = pivots(c, EQ_LEN);
  const equal: PacEqual[] = [];
  for (const [list, high] of [[small.highs, true], [small.lows, false]] as const) {
    for (let k = 1; k < list.length; k++) {
      const a = list[k - 1].at;
      const b = list[k].at;
      const pa = high ? c.high[a] : c.low[a];
      const pb = high ? c.high[b] : c.low[b];
      if (Math.abs(pa - pb) < EQ_THRESHOLD * range[b]) equal.push([a, b, (pa + pb) / 2, high]);
    }
  }
  equal.sort((x, y) => x[1] - y[1]);

  // The latest swing range: from the older of the last swing high and low, its highest high and lowest low.
  const lastH = swing.highs[swing.highs.length - 1];
  const lastL = swing.lows[swing.lows.length - 1];
  let zone: Pac["range"] = null;
  let extremes: Pac["extremes"] = null;
  if (lastH && lastL) {
    const from = Math.min(lastH.at, lastL.at);
    let top = -Infinity;
    let bottom = Infinity;
    let topAt = from;
    let bottomAt = from;
    for (let i = from; i < n; i++) {
      if (c.high[i] > top) [top, topAt] = [c.high[i], i];
      if (c.low[i] < bottom) [bottom, bottomAt] = [c.low[i], i];
    }
    zone = { from, top, bottom };
    extremes = { high: [topAt, top], low: [bottomAt, bottom], trendUp: swing.trend >= 0 };
  }

  // Fair value gaps not yet filled.
  const gaps: (PacZone & { open: boolean })[] = [];
  for (let i = 2; i < n; i++) {
    for (const g of gaps) if (g.open && (g[3] ? c.low[i] < g[2] : c.high[i] > g[1])) g.open = false;
    if (c.low[i] > c.high[i - 2] && c.close[i - 1] > c.high[i - 2] && c.low[i] - c.high[i - 2] < WIDE * range[i]) gaps.push(Object.assign([i - 1, c.low[i], c.high[i - 2], true] as PacZone, { open: true }));
    else if (c.high[i] < c.low[i - 2] && c.close[i - 1] < c.low[i - 2] && c.low[i - 2] - c.high[i] < WIDE * range[i]) gaps.push(Object.assign([i - 1, c.low[i - 2], c.high[i], false] as PacZone, { open: true }));
  }
  const fvg = gaps.filter((g) => g.open).slice(-KEEP_FVG).map((g) => [g[0], g[1], g[2], g[3]] as PacZone);

  // Swing points: each high against the previous high, each low against the previous low.
  const points: Pac["points"] = [];
  swing.highs.forEach((p, k) => {
    if (k > 0) points.push([p.at, c.high[p.at], c.high[p.at] > c.high[swing.highs[k - 1].at] ? "HH" : "LH"]);
  });
  swing.lows.forEach((p, k) => {
    if (k > 0) points.push([p.at, c.low[p.at], c.low[p.at] > c.low[swing.lows[k - 1].at] ? "HL" : "LL"]);
  });
  points.sort((a, b) => a[0] - b[0]);

  return {
    points,
    swing: swing.breaks,
    internal: internal.breaks,
    swingOb: swing.obs,
    internalOb: internal.obs,
    equal: equal.slice(-KEEP_EQ),
    range: zone,
    extremes,
    fvg,
  };
}
