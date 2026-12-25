import "server-only";
// DVRS: the plain relative strength line (the stock's close over the index's close) with its own
// average, its crosses and its new highs. Unlike LuxRS, the line is not adjusted for how far the price
// is from its 52-week high. The browser gets only the finished series.
import { highestSinceListing } from "./luxrs";
import { crossover, crossunder, ema, shift, sma, type Series } from "./pine";

export type LineAverage = { type: "ema" | "sma"; length: number };
export const LINE_AVERAGE: LineAverage = { type: "ema", length: 21 };

/** Keeps a member's own average in a sane range (it arrives from the browser). */
export function cleanAverage(raw: Partial<LineAverage> | null | undefined): LineAverage {
  const n = raw?.length;
  return {
    type: raw?.type === "sma" ? "sma" : "ema",
    length: typeof n === "number" && Number.isFinite(n) ? Math.round(Math.min(200, Math.max(2, n))) : LINE_AVERAGE.length,
  };
}

/** The average's direction is read over a week of daily bars: against the bar before, an EMA rises
 *  exactly when the line is above it, which would add nothing. */
const DIRECTION_BARS = 5;

/** The line's average, where the line crosses it, and the background per bar: g (above a rising
 *  average), r (below a falling one), n (neither), - (not enough history). */
export function lineAverage(rs: Series, a: LineAverage = LINE_AVERAGE): { avg: Series; up: boolean[]; down: boolean[]; bg: string } {
  const avg = a.type === "sma" ? sma(rs, a.length) : ema(rs, a.length);
  const bg = rs
    .map((v, i) => {
      const before = i >= DIRECTION_BARS ? avg[i - DIRECTION_BARS] : NaN;
      if (Number.isNaN(v) || Number.isNaN(avg[i]) || Number.isNaN(before)) return "-";
      return v > avg[i] && avg[i] > before ? "g" : v < avg[i] && avg[i] < before ? "r" : "n";
    })
    .join("");
  return { avg, up: crossover(rs, avg), down: crossunder(rs, avg), bg };
}

export interface DvrsResult {
  rs: Series;
  avg: Series;
  up: boolean[];
  down: boolean[];
  bg: string;
  newHigh: boolean[];
  /** A new one-year high of the line while the price has not made one. */
  beforePrice: boolean[];
}

/** `year`: bars in a year (252 daily, 52 weekly, 12 monthly). `bench` is aligned to the stock's bars. */
export function dvrs(close: Series, bench: Series, year = 252): DvrsResult {
  const rs = close.map((c, i) => (bench[i] > 0 && Number.isFinite(c) ? c / bench[i] : NaN));
  // Stocks listed under a year ago: against the highest since listing (from the 20th bar), as LuxRS does.
  const prevRs = highestSinceListing(shift(rs), year);
  const prevPrice = highestSinceListing(shift(close), year);
  // (A comparison with NaN is false: no mark until there is something to compare with.)
  const newHigh = rs.map((v, i) => v > prevRs[i]);
  return {
    rs,
    ...lineAverage(rs),
    newHigh,
    beforePrice: newHigh.map((n, i) => n && close[i] <= prevPrice[i]),
  };
}
