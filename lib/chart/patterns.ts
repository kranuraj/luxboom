import "server-only";
import type { Candles } from "./types";

// Three candle patterns, found on the server; the browser only draws the marks.
//  Engulfing: the body swallows the previous opposite-colour body (control flips).
//  Hammer: a long lower wick under a small body near the top (buyers defend a level); its
//    mirror, a long upper wick under a small body near the bottom, is the bearish one.
//  Inside bar: one or more bars inside a "mother" bar's range (compression), and the first close
//    beyond the mother's range (the breakout, or a break down that invalidates it).
// Each mark says whether it came "in context" (a bullish pattern at the lowest low of the last
// 10 bars, a bearish one at the highest high) and whether the candle is tiny (range under half
// of the 14-bar average range).

/** [bar, bullish, in context, tiny] */
export type CpMark = [number, boolean, boolean, boolean];
/** [mother bar, last inside bar, breakout bar or -1, breakout up, in an uptrend] */
export type CpBox = [number, number, number, boolean, boolean];
/** Double bottom: [first low, second low, neckline bar, neckline price, breakout bar or -1] */
export type CpDouble = [number, number, number, number, number];
/** Double top: the same shape upside down: [first high, second high, neckline bar, neckline price, breakdown bar or -1] */
export type Patterns = { engulf: CpMark[]; hammer: CpMark[]; inside: CpBox[]; double: CpDouble[]; doubleTop: CpDouble[]; vcp: CpVcp[] };

const LOOK = 10;

export function patterns(c: Candles): Patterns {
  const { open: o, high: h, low: l, close: cl } = c;
  const n = cl.length;
  const range = (i: number) => h[i] - l[i];
  const avgRange: number[] = new Array(n).fill(NaN);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    sum += range(i);
    if (i >= 14) sum -= range(i - 14);
    avgRange[i] = sum / Math.min(i + 1, 14);
  }
  const tiny = (i: number) => range(i) < 0.5 * avgRange[i];
  const ctx = (i: number, bull: boolean) => {
    for (let k = Math.max(0, i - LOOK + 1); k <= i; k++) {
      if (bull ? l[k] < l[i] : h[k] > h[i]) return false;
    }
    return true;
  };
  const mark = (i: number, bull: boolean): CpMark => [i, bull, ctx(i, bull), tiny(i)];
  const ok = (i: number) => [o[i], h[i], l[i], cl[i]].every(Number.isFinite) && range(i) > 0;

  const engulf: CpMark[] = [];
  const hammer: CpMark[] = [];
  for (let i = 1; i < n; i++) {
    if (!ok(i) || !ok(i - 1)) continue;
    const pBody = Math.abs(cl[i - 1] - o[i - 1]);
    const body = Math.abs(cl[i] - o[i]);
    if (body > pBody && pBody > 0) {
      // The low (or high) is often the previous candle's, so either one counts as in context.
      const two = (bull: boolean): CpMark => [i, bull, ctx(i, bull) || ctx(i - 1, bull), tiny(i)];
      if (cl[i - 1] < o[i - 1] && cl[i] > o[i] && o[i] <= cl[i - 1] && cl[i] >= o[i - 1]) engulf.push(two(true));
      else if (cl[i - 1] > o[i - 1] && cl[i] < o[i] && o[i] >= cl[i - 1] && cl[i] <= o[i - 1]) engulf.push(two(false));
    }
  }
  for (let i = 0; i < n; i++) {
    if (!ok(i)) continue;
    const r = range(i);
    const body = Math.abs(cl[i] - o[i]);
    const top = Math.max(o[i], cl[i]);
    const bot = Math.min(o[i], cl[i]);
    const lower = bot - l[i];
    const upper = h[i] - top;
    if (body <= 0.35 * r && lower >= 2 * Math.max(body, r * 0.05) && upper <= 0.15 * r) hammer.push(mark(i, true));
    else if (body <= 0.35 * r && upper >= 2 * Math.max(body, r * 0.05) && lower <= 0.15 * r) hammer.push(mark(i, false));
  }

  // Uptrend at the mother bar: its close above the 20-bar average, and the 20 above the 50.
  const sma = (len: number) => {
    const out: number[] = new Array(n).fill(NaN);
    let s = 0;
    for (let i = 0; i < n; i++) {
      s += cl[i];
      if (i >= len) s -= cl[i - len];
      if (i >= len - 1) out[i] = s / len;
    }
    return out;
  };
  const s20 = sma(20);
  const s50 = sma(50);
  const uptrend = (i: number) => cl[i] > s20[i] && s20[i] > s50[i];
  const inside: CpBox[] = [];
  for (let m = 0; m < n - 1; ) {
    let last = m;
    while (last + 1 < n && ok(last + 1) && h[last + 1] <= h[m] && l[last + 1] >= l[m]) last++;
    if (last === m || !ok(m)) {
      m++;
      continue;
    }
    let brk = -1;
    let up = false;
    // The first close beyond the mother's range, however late: up is a success, down invalidates it.
    for (let k = last + 1; k < n; k++) {
      if (cl[k] > h[m]) [brk, up] = [k, true];
      else if (cl[k] < l[m]) [brk, up] = [k, false];
      if (brk >= 0) break;
    }
    inside.push([m, last, brk, up, uptrend(m)]);
    m = last + 1;
  }
  // Double top: the double bottom found on the chart turned upside down.
  const flipped = { ...c, high: c.low.map((v) => -v), low: c.high.map((v) => -v), close: c.close.map((v) => -v), open: c.open.map((v) => -v) };
  const doubleTop = doubleBottoms(flipped).map(([a, b, nb, neck, brk]): CpDouble => [a, b, nb, -neck, brk]);
  return { engulf, hammer, inside, double: doubleBottoms(c), doubleTop, vcp: vcps(c) };
}

// Double bottom (the pivot method of TradingView's auto chart-pattern scripts): two swing lows
// (PIVOT bars either side) 10–60 bars apart, level within 0.75 × ATR(14), a neckline (the highest
// high between them) at least 2 × ATR above, price falling into the first low, and the breakout the
// first close above the neckline within 40 bars of the second low (a close below both lows first
// cancels it). Patterns still waiting for their breakout are kept only while that is possible.
const PIVOT = 5;
function doubleBottoms(c: Candles): CpDouble[] {
  const { high: h, low: l, close: cl } = c;
  const n = cl.length;
  const atr: number[] = new Array(n).fill(NaN);
  let a = 0;
  for (let i = 0; i < n; i++) {
    const tr = i === 0 ? h[i] - l[i] : Math.max(h[i] - l[i], Math.abs(h[i] - cl[i - 1]), Math.abs(l[i] - cl[i - 1]));
    a = i === 0 ? tr : (a * 13 + tr) / 14;
    atr[i] = a;
  }
  const pivots: number[] = [];
  for (let i = PIVOT; i < n - PIVOT; i++) {
    let low = true;
    for (let k = i - PIVOT; k <= i + PIVOT && low; k++) if (k !== i && l[k] < l[i]) low = false;
    if (low) pivots.push(i);
  }
  const out: CpDouble[] = [];
  let usedUntil = -1;
  for (let b = 1; b < pivots.length; b++) {
    const i2 = pivots[b];
    if (i2 <= usedUntil) continue;
    for (let a2 = b - 1; a2 >= 0; a2--) {
      const i1 = pivots[a2];
      const gap = i2 - i1;
      if (gap < 10) continue;
      if (gap > 60) break;
      const tol = 0.75 * atr[i2];
      if (Math.abs(l[i2] - l[i1]) > tol) continue;
      // Nothing lower in between (the two lows are the bottom of the W).
      let neckBar = i1;
      let lowest = Infinity;
      for (let k = i1 + 1; k < i2; k++) {
        if (h[k] > h[neckBar] || neckBar === i1) neckBar = k;
        lowest = Math.min(lowest, l[k]);
      }
      const floor = Math.min(l[i1], l[i2]);
      if (lowest < floor) continue;
      const neck = h[neckBar];
      if (neck - Math.max(l[i1], l[i2]) < 2 * atr[i2]) continue;
      // Price came down into the first low: a higher high in the 20 bars before it than the neckline.
      let before = -Infinity;
      for (let k = Math.max(0, i1 - 20); k < i1; k++) before = Math.max(before, h[k]);
      if (before < neck) continue;
      let brk = -1;
      let dead = false;
      for (let k = i2 + 1; k < n && k <= i2 + 40; k++) {
        if (cl[k] < floor) {
          dead = true;
          break;
        }
        if (cl[k] > neck) {
          brk = k;
          break;
        }
      }
      // Waiting for a breakout: only while the 40 bars haven't run out.
      if (dead || (brk < 0 && n - 1 > i2 + 40)) continue;
      out.push([i1, i2, neckBar, neck, brk]);
      usedUntil = brk >= 0 ? brk : n;
      break;
    }
  }
  return out;
}

// ── VCP: Minervini's volatility contraction pattern (docs/vcp.md) ─────────────────────────────────
// A base in an uptrend where each pullback (contraction, "T") is shallower than the last, lows hold or
// rise, highs stay under the base's left high, and volume dries up; the pivot is the high where the
// last contraction began. Rules are kept a little loose (about 20%), so near-VCPs are suggested too.

export type CpVcp = {
  /** The swing points, left high first: [bar, price] (high, low, high, low…). */
  pts: [number, number][];
  /** Each contraction's depth in % (high to the next low). */
  depths: number[];
  pivot: number;
  pivotBar: number;
  /** First close above the pivot, or -1 while still forming. */
  brk: number;
  /** Breakout day's volume ÷ its 50-day average (0 when none). */
  brkVol: number;
  /** Last contraction's average volume ÷ the first's (under 1: drying up). */
  dry: number;
};

function swings(c: Candles): [number, number, boolean][] {
  // Zigzag: a swing ends once price turns back by 3% or 1.5 × ATR(14), whichever is larger.
  const { high: h, low: l, close: cl } = c;
  const n = cl.length;
  const out: [number, number, boolean][] = [];
  if (n < 3) return out;
  let atr = h[0] - l[0];
  let dir = 0;
  let [hiBar, hiP, loBar, loP] = [0, h[0], 0, l[0]];
  for (let i = 1; i < n; i++) {
    const tr = Math.max(h[i] - l[i], Math.abs(h[i] - cl[i - 1]), Math.abs(l[i] - cl[i - 1]));
    atr = (atr * 13 + tr) / 14;
    const th = (p: number) => Math.max(0.03 * p, 1.5 * atr);
    if (dir >= 0 && h[i] > hiP) [hiBar, hiP] = [i, h[i]];
    if (dir <= 0 && l[i] < loP) [loBar, loP] = [i, l[i]];
    if (dir >= 0 && hiBar < i && l[i] < hiP - th(hiP)) {
      out.push([hiBar, hiP, true]);
      dir = -1;
      [loBar, loP] = [i, l[i]];
    } else if (dir <= 0 && loBar < i && h[i] > loP + th(loP)) {
      out.push([loBar, loP, false]);
      dir = 1;
      [hiBar, hiP] = [i, h[i]];
    }
  }
  // The swing still in progress counts too (a contraction can be forming right now).
  out.push(dir > 0 ? [hiBar, hiP, true] : [loBar, loP, false]);
  return out;
}

export function vcps(c: Candles): CpVcp[] {
  const { high: h, low: l, close: cl, volume: v } = c;
  const n = cl.length;
  const sw = swings(c);
  const sma = (src: number[], len: number, i: number) => {
    if (i < len - 1) return NaN;
    let s = 0;
    for (let k = i - len + 1; k <= i; k++) s += src[k] || 0;
    return s / len;
  };
  const avgVol = (a: number, b: number) => {
    let s = 0;
    for (let k = a; k <= b; k++) s += v[k] || 0;
    return s / Math.max(1, b - a + 1);
  };
  const out: CpVcp[] = [];
  let busyUntil = -1;
  for (let s = 0; s < sw.length; s++) {
    const [b0, h0, isHigh] = sw[s];
    if (!isHigh || b0 <= busyUntil) continue;
    // Uptrend before the base: up at least 25% from the low of the 120 bars before, and above its 50-day average.
    let priorLow = Infinity;
    for (let k = Math.max(0, b0 - 120); k < b0; k++) priorLow = Math.min(priorLow, l[k]);
    const s50 = sma(cl, 50, b0);
    if (!(h0 >= priorLow * 1.25) || !(cl[b0] > s50)) continue;
    // Walk forward: high, low, high, low…, while each contraction keeps the rules.
    const pts: [number, number][] = [[b0, h0]];
    const depths: number[] = [];
    let best: { pts: [number, number][]; depths: number[] } | null = null;
    for (let k = s + 1; k + 1 <= sw.length; k += 2) {
      const lo = sw[k];
      if (!lo || lo[2]) break;
      const prevHigh = pts[pts.length - 1][1];
      const d = ((prevHigh - lo[1]) / prevHigh) * 100;
      const prevD = depths[depths.length - 1];
      const prevLow = pts.length > 1 ? pts[pts.length - 2][1] : -Infinity;
      if (depths.length === 0 ? d < 6 || d > 50 : d > prevD * 1.2 || lo[1] < prevLow * 0.98) break;
      if (lo[0] - b0 > 300) break;
      pts.push([lo[0], lo[1]]);
      depths.push(d);
      if (depths.length >= 2 && d <= 15 && d <= depths[0] * 0.7 && lo[0] - b0 >= 10) best = { pts: [...pts], depths: [...depths] };
      const hi = sw[k + 1];
      // The next high must stay under the base's left high (a little over is allowed) and above the low.
      // Lower highs: each rally tops out at or under the one before (3% leeway), never above the left high.
      if (!hi || !hi[2] || hi[1] > h0 * 1.03 || hi[1] > prevHigh * 1.03 || depths.length >= 6) break;
      pts.push([hi[0], hi[1]]);
    }
    if (!best) continue;
    const lastLow = best.pts[best.pts.length - 1];
    // Stage 2 trend where the base ends (the owner's VCP screener, daily form): within 25% of the 52-week
    // high, at least 30% above the 52-week low, close over the 50-day average, the 50 over the 200, and
    // the 200 rising (a month ago lower).
    {
      const e = lastLow[0];
      let hi52 = -Infinity;
      let lo52 = Infinity;
      for (let k = Math.max(0, e - 250); k <= e; k++) {
        hi52 = Math.max(hi52, h[k]);
        lo52 = Math.min(lo52, l[k]);
      }
      const a50 = sma(cl, 50, e);
      const a200 = sma(cl, 200, e);
      const a200ago = sma(cl, 200, e - 25);
      const trendOk =
        cl[e] >= 0.75 * hi52 && cl[e] >= 1.3 * lo52 && cl[e] > a50 * 0.97 && (!Number.isFinite(a200) || (a50 > a200 && (!Number.isFinite(a200ago) || a200 >= a200ago)));
      if (!trendOk) continue;
    }
    const pivotPt = best.pts[best.pts.length - 2];
    const pivot = pivotPt[1];
    const first = best.pts[1][0];
    const dry = avgVol(best.pts[best.pts.length - 2][0], lastLow[0]) / Math.max(1, avgVol(b0, first));
    if (!(dry < 1)) continue;
    // Breakout: the first close above the pivot within 30 bars of the last low; a close under that low first ends it.
    let brk = -1;
    let dead = false;
    for (let k = lastLow[0] + 1; k < n && k <= lastLow[0] + 30; k++) {
      if (cl[k] < lastLow[1]) {
        dead = true;
        break;
      }
      if (cl[k] > pivot) {
        brk = k;
        break;
      }
    }
    if (dead || (brk < 0 && n - 1 > lastLow[0] + 30)) continue;
    const av50 = brk >= 0 ? sma(v, 50, brk - 1) : NaN;
    out.push({
      pts: best.pts,
      depths: best.depths.map((d) => Math.round(d * 10) / 10),
      pivot,
      pivotBar: pivotPt[0],
      brk,
      brkVol: brk >= 0 && av50 > 0 ? Math.round(((v[brk] || 0) / av50) * 10) / 10 : 0,
      dry: Math.round(dry * 100) / 100,
    });
    busyUntil = brk >= 0 ? brk : n;
  }
  return out;
}
