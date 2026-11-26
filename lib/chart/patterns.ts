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
export type Patterns = { engulf: CpMark[]; hammer: CpMark[]; inside: CpBox[] };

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
  return { engulf, hammer, inside };
}
