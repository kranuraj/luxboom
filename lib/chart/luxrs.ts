import "server-only";
// LuxRS V05.02, ported from scanner/rs.py (itself a verified port of the Pine indicator), plus the
// plotted parts rs.py doesn't need: the RS line's fast EMA 10 / slow SMA 50, their cloud and crosses.
// Defaults as in the indicator: 52-week price high on, ATR adjustment off.
import { clamp, crossover, crossunder, ema, highest, rsi as pineRsi, shift, sma, stdev, type Series } from "./pine";
import type { Candles } from "./types";

const RSI_LENGTH = 14;
const FAST_INTRA = 10, SLOW_INTRA = 21;
const FAST_DAILY = 5, SLOW_DAILY = 20;
const FAST_WEEK = 3, SLOW_WEEK = 10;
const BB_LENGTH = 20, BB_MULT = 2;
const TREND_SMOOTH = 5;
export const BULL_BACKGROUND = 20;
export const BEAR_BACKGROUND = -20;
const STRONG_BULL = 60;

export interface LuxRsResult {
  rs: Series;
  fastMa: Series;
  slowMa: Series;
  bullishCross: boolean[];
  bearishCross: boolean[];
  /** Smoothed Trend Score (−100 to 100). */
  trend: Series;
  /** Momentum Score: (RSI − 50) × 2. */
  momentum: Series;
  rsNewHigh: boolean[];
  rsBeforePrice: boolean[];
  bullBackground: boolean[];
  bullBackgroundStarted: boolean[];
  trendUp: boolean[];
  strongBull: boolean[];
  marketChange: Series;
  stockChange: Series;
}

/** Monday-to-Sunday week key, as pandas' to_period("W-SUN"). */
function weekKey(t: number): number {
  const d = new Date(t);
  const dow = (d.getUTCDay() + 6) % 7; // Monday = 0
  return Math.floor(t / 86_400_000) - dow;
}

/** A weekly EMA as request.security(..., "W") shows it on each daily bar (rs.py weekly_on_daily). */
function weeklyOnDaily(time: number[], close: Series, length: number): Series {
  const codes: number[] = [];
  const weekly: number[] = [];
  let lastKey = NaN;
  time.forEach((t, i) => {
    const k = weekKey(t);
    if (k !== lastKey) {
      weekly.push(close[i]);
      lastKey = k;
    } else {
      weekly[weekly.length - 1] = close[i];
    }
    codes.push(weekly.length - 1);
  });
  const e = ema(weekly, length);
  return codes.map((c, i) => {
    const lastOfWeek = i === codes.length - 1 || codes[i + 1] !== c;
    return lastOfWeek ? e[c] : c > 0 ? e[c - 1] : NaN;
  });
}

/** The benchmark's close on each of the stock's days (the last known close where it has no bar). */
export function alignBenchmark(time: number[], benchTime: number[], benchClose: number[]): Series {
  const out: number[] = [];
  let j = 0;
  let last = NaN;
  for (const t of time) {
    while (j < benchTime.length && benchTime[j] <= t) {
      if (!Number.isNaN(benchClose[j])) last = benchClose[j];
      j++;
    }
    out.push(last);
  }
  return out;
}

/** Young listings: below `min` bars nothing; until a full window, the highest since the first bar
 *  (what a 52-week high is for a stock not yet a year old); after that the usual rolling high. */
const YOUNG_MIN = 20;
export function highestSinceListing(s: Series, len: number): Series {
  const roll = highest(s, len);
  let max = NaN;
  return s.map((v, i) => {
    if (!Number.isNaN(v)) max = Number.isNaN(max) ? v : Math.max(max, v);
    if (i >= len - 1) return roll[i];
    return i >= YOUNG_MIN - 1 ? max : NaN;
  });
}

/** `year`: bars in a year (252 daily, 52 weekly). `bench` is aligned to the stock's bars. */
export function luxrs(c: Candles, bench: Series, year = 252): LuxRsResult {
  const close = c.close;
  const n = close.length;

  const baseRs = close.map((cl, i) => (bench[i] !== 0 ? cl / bench[i] : NaN));
  // A stock under a year old is measured against its highest since listing (from its 20th bar);
  // older stocks exactly as the scanner does it.
  const hi = n < year ? highestSinceListing : highest;
  const highest52 = hi(close, year);
  const rs = baseRs.map((b, i) => (highest52[i] !== 0 ? b * (close[i] / highest52[i]) : NaN));
  const prevRsHigh = hi(shift(rs), year);
  const prevPriceHigh = hi(shift(close), year);
  const rsNewHigh = rs.map((v, i) => !Number.isNaN(v) && !Number.isNaN(prevRsHigh[i]) && v > prevRsHigh[i]);
  const priceNewHigh = close.map((cl, i) => !Number.isNaN(prevPriceHigh[i]) && cl > prevPriceHigh[i]);
  const rsBeforePrice = rsNewHigh.map((v, i) => v && !priceNewHigh[i]);

  const fastMa = ema(rs, 10);
  const slowMa = sma(rs, 50);

  const rsiV = pineRsi(close, RSI_LENGTH);
  const momentum = rsiV.map((v) => (v - 50) * 2);

  const md = (fast: Series, slow: Series) =>
    fast.map((f, i) => clamp((slow[i] !== 0 ? ((f - slow[i]) / slow[i]) * 100 : 0) * 5));
  const maIntra = md(ema(close, FAST_INTRA), ema(close, SLOW_INTRA));
  const maDaily = md(ema(close, FAST_DAILY), ema(close, SLOW_DAILY));
  const maWeek = md(weeklyOnDaily(c.time, close, FAST_WEEK), weeklyOnDaily(c.time, close, SLOW_WEEK));
  const maScore = maIntra.map((v, i) => (v + maDaily[i] + maWeek[i]) / 3);

  const basis = sma(close, BB_LENGTH);
  const dev = stdev(close, BB_LENGTH).map((s) => s * BB_MULT);
  const bbScore = close.map((cl, i) => {
    const rng = 2 * dev[i];
    const pos = rng !== 0 ? ((cl - (basis[i] - dev[i])) / rng) * 100 : 50;
    return (pos - 50) * 2;
  });

  const marketChange = bench.map((b, i) => {
    const p = i > 0 ? bench[i - 1] : NaN;
    return p !== 0 ? ((b - p) / p) * 100 : 0;
  });
  const stockChange = close.map((cl, i) => {
    const p = i > 0 ? close[i - 1] : NaN;
    return p !== 0 ? ((cl - p) / p) * 100 : 0;
  });
  const rsScore = stockChange.map((s, i) => clamp((s - marketChange[i]) * 10));

  const raw = momentum.map((m, i) => m * 0.25 + maScore[i] * 0.35 + bbScore[i] * 0.2 + rsScore[i] * 0.2);
  const trend = ema(raw, TREND_SMOOTH);

  const bullBackground = trend.map((t) => t > BULL_BACKGROUND);
  const bullBackgroundStarted = bullBackground.map((b, i) => b && !(i > 0 && bullBackground[i - 1]));
  const level = (v: number) => new Array<number>(n).fill(v);

  return {
    rs, fastMa, slowMa,
    bullishCross: crossover(fastMa, slowMa),
    bearishCross: crossunder(fastMa, slowMa),
    trend, momentum, rsNewHigh, rsBeforePrice, bullBackground, bullBackgroundStarted,
    trendUp: crossover(trend, level(0)),
    strongBull: crossover(trend, level(STRONG_BULL)),
    marketChange, stockChange,
  };
}
