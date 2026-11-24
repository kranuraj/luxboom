import "server-only";
// LuxVol V03, ported from the Pine source with its default inputs.
import { highest, lowest, sma, sum, type Series } from "./pine";
import type { Candles } from "./types";

const POCKET_PIVOT_LOOKBACK = 10;
const VOLUME_AVERAGE = 50;
const DRY_FRACTION = 5;
const HVY = 252;
const HVQ = 63;
const BOOM = 2.5;
const TURNOVER_LOOKBACK = 50;
const TURNOVER_TREND_BARS = 20;
export const TURNOVER_TREND_PCT = 10;
export const RVOL_HIGH = 1.5;
const UD_LOOKBACK = 50;
export const UD_BULL = 1.2;
export const UD_BEAR = 0.8;

/** Column colour keys; the chart maps them to LuxVol's colours. */
export type VolColor = "up" | "down" | "low" | "pocket" | "dry" | "lowest";

export interface LuxVolResult {
  sma: Series;
  color: VolColor[];
  /** Highest volume labels (HVE all loaded history / HVY / HVQ) and lowest volume marks (Y / Q). */
  high: ("HVE" | "HVY" | "HVQ" | null)[];
  low: ("Y" | "Q" | null)[];
  pocketPivot: boolean[];
  volumeBoom: boolean[];
  rvol: Series;
  dry: boolean[];
}

export function luxvol(c: Candles): LuxVolResult {
  const { open, close, volume } = c;
  const n = volume.length;
  const avg = sma(volume, VOLUME_AVERAGE);
  const rvol = volume.map((v, i) => (avg[i] > 0 ? v / avg[i] : NaN));
  const green = close.map((cl, i) => cl >= open[i]);
  const red = close.map((cl, i) => cl < open[i]);
  const below = volume.map((v, i) => v < avg[i]);
  const dry = volume.map((v, i) => v < avg[i] / DRY_FRACTION);

  const highestDown = highest(volume.map((v, i) => (red[i] ? v : 0)), POCKET_PIVOT_LOOKBACK);
  const pocketPivot = volume.map((v, i) => green[i] && v > highestDown[i]);

  const hve: boolean[] = [];
  let maxEver = NaN;
  for (let i = 0; i < n; i++) {
    hve.push(!Number.isNaN(maxEver) && volume[i] >= maxEver);
    maxEver = Math.max(Number.isNaN(maxEver) ? 0 : maxEver, Number.isNaN(volume[i]) ? 0 : volume[i]);
  }
  const yHigh = highest(volume, HVY);
  const qHigh = highest(volume, HVQ);
  const hvy = volume.map((v, i) => v >= yHigh[i]);
  const hvq = volume.map((v, i) => v >= qHigh[i]);
  const volumeBoom = volume.map((v, i) => green[i] && v >= avg[i] * BOOM);

  const yLow = lowest(volume, 252);
  const qLow = lowest(volume, 63);
  const lvy = volume.map((v, i) => v <= yLow[i]);
  const lvq = volume.map((v, i) => v <= qLow[i]);

  const color: VolColor[] = volume.map((_, i) => {
    const base: VolColor = green[i] ? "up" : "down";
    let col: VolColor = base;
    if (below[i]) col = "low";
    if (dry[i]) col = "dry";
    if (lvy[i]) col = "lowest";
    if (lvq[i]) col = "lowest";
    if (pocketPivot[i]) col = "pocket";
    const record: VolColor = green[i] ? "pocket" : "down";
    if (hve[i]) col = record;
    if (hvy[i] && !hve[i]) col = record;
    if (hvq[i] && !hvy[i] && !hve[i]) col = record;
    return col;
  });

  const high = volume.map((_, i) => (hve[i] ? "HVE" : hvy[i] ? "HVY" : hvq[i] ? "HVQ" : null) as LuxVolResult["high"][number]);
  const low = volume.map((_, i) => (lvy[i] ? "Y" : lvq[i] ? "Q" : null) as LuxVolResult["low"][number]);

  return { sma: avg, color, high, low, pocketPivot, volumeBoom, rvol, dry };
}

export interface VolStats {
  /** Average daily turnover (volume × close, 50 days) in ₹ crore, and its change vs 20 days ago (%). */
  turnoverCr: number | null;
  turnoverChange: number | null;
  rvol: number | null;
  dry: boolean;
  /** Up-volume ÷ down-volume over 50 bars. */
  udRatio: number | null;
}

const fin = (v: number) => (Number.isFinite(v) ? v : null);

/** Stats table: turnover always from daily candles; RVOL and U/D from the chart's own bars. */
export function volStats(daily: Candles, chart: Candles, vol: LuxVolResult): VolStats {
  const turnover = sma(daily.volume.map((v, i) => v * daily.close[i]), TURNOVER_LOOKBACK);
  const now = turnover[turnover.length - 1];
  const prev = turnover[turnover.length - 1 - TURNOVER_TREND_BARS];
  const { close, volume } = chart;
  const up = sum(close.map((cl, i) => (i > 0 && cl > close[i - 1] ? volume[i] : 0)), UD_LOOKBACK);
  const down = sum(close.map((cl, i) => (i > 0 && cl < close[i - 1] ? volume[i] : 0)), UD_LOOKBACK);
  const last = close.length - 1;
  return {
    turnoverCr: fin(now / 1e7),
    turnoverChange: prev > 0 ? fin((now / prev - 1) * 100) : null,
    rvol: fin(vol.rvol[last]),
    dry: vol.dry[last] ?? false,
    udRatio: down[last] > 0 ? fin(up[last] / down[last]) : null,
  };
}
