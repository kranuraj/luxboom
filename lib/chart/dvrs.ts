import "server-only";
// DVRS: the plain relative strength line (the stock's close over the index's close) with its own
// average, its crosses and its new highs. Unlike LuxRS, the line is not adjusted for how far the price
// is from its 52-week high. The browser gets only the finished series.
import { highestSinceListing } from "./luxrs";
import { crossover, crossunder, ema, rsi, shift, sma, type Series } from "./pine";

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

/** The scores look at the line's last 3 months (daily bars), and need at least a month of it. */
const SCORE_BARS = 63;
const SCORE_MIN = 21;
/** The Trend Score is the mean of the last few bars, so one jumpy day doesn't swing it. */
const SCORE_SMOOTH = 3;
const clamp = (v: number) => Math.max(-100, Math.min(100, v));

/** The line's own Trend Score on a bar, −100 to +100: equal parts of how far it is from its average, how fast that
 *  average is moving, and where the line sits in its 3-month range. The first two are measured against the
 *  line's usual daily move, so a quiet stock and a wild one read on the same scale. */
function trendAt(rs: Series, avg: Series, i: number, length: number): number {
  const from = Math.max(0, i - SCORE_BARS + 1);
  const part = rs.slice(from, i + 1).filter(Number.isFinite);
  const before = avg[i - DIRECTION_BARS];
  if (part.length < SCORE_MIN || !Number.isFinite(rs[i]) || !(avg[i] > 0) || !(before > 0)) return NaN;
  const moves = part.slice(1).map((v, k) => v / part[k] - 1);
  const mean = moves.reduce((a, b) => a + b, 0) / moves.length;
  const usual = Math.sqrt(moves.reduce((a, b) => a + (b - mean) ** 2, 0) / moves.length);
  const low = Math.min(...part), high = Math.max(...part);
  if (!(usual > 0) || !(high > low)) return 0;
  // How far a line that wanders at random usually gets from an average of this length, and how far that
  // average usually moves in a week. Twice the usual scores 100.
  const reach = (usual * Math.sqrt(length - 1)) / 2;
  const drift = (usual * DIRECTION_BARS * Math.sqrt(length - 1)) / (length + 1);
  const distance = clamp(((rs[i] / avg[i] - 1) / reach) * 50);
  const slope = clamp(((avg[i] / before - 1) / drift) * 50);
  const place = ((rs[i] - low) / (high - low)) * 200 - 100;
  return (distance + slope + place) / 3;
}

/** DVRS's Trend Score on the latest bar (null without enough history). */
export function lineTrend(rs: Series, avg: Series, length: number): number | null {
  const last = Array.from({ length: SCORE_SMOOTH }, (_, k) => trendAt(rs, avg, rs.length - 1 - k, length)).filter(Number.isFinite);
  return last.length === SCORE_SMOOTH ? last.reduce((a, b) => a + b, 0) / SCORE_SMOOTH : null;
}

/** DVRS's Momentum Score on the latest bar, −100 to +100: the RSI (14) of the line itself, centred on 0. */
export function lineMomentum(rs: Series): number | null {
  const from = rs.findIndex(Number.isFinite);
  const v = from < 0 || rs.length - from < SCORE_MIN ? NaN : rsi(rs.slice(from), 14).at(-1)!;
  return Number.isFinite(v) ? (v - 50) * 2 : null;
}

/** The line's average, where the line crosses it, its Trend Score, and the background per bar: g (above a rising
 *  average), r (below a falling one), n (neither), - (not enough history). */
export function lineAverage(rs: Series, a: LineAverage = LINE_AVERAGE): { avg: Series; up: boolean[]; down: boolean[]; bg: string; ts: number | null } {
  const avg = a.type === "sma" ? sma(rs, a.length) : ema(rs, a.length);
  const bg = rs
    .map((v, i) => {
      const before = i >= DIRECTION_BARS ? avg[i - DIRECTION_BARS] : NaN;
      if (Number.isNaN(v) || Number.isNaN(avg[i]) || Number.isNaN(before)) return "-";
      return v > avg[i] && avg[i] > before ? "g" : v < avg[i] && avg[i] < before ? "r" : "n";
    })
    .join("");
  return { avg, up: crossover(rs, avg), down: crossunder(rs, avg), bg, ts: lineTrend(rs, avg, a.length) };
}

export interface DvrsResult {
  rs: Series;
  avg: Series;
  up: boolean[];
  down: boolean[];
  bg: string;
  /** Trend and Momentum Scores of the line on the latest bar. */
  ts: number | null;
  ms: number | null;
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
    ms: lineMomentum(rs),
    newHigh,
    beforePrice: newHigh.map((n, i) => n && close[i] <= prevPrice[i]),
  };
}
