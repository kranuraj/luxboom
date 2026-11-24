import "server-only";
// LuxBoom V5.02, ported from the Pine source line by line. Server-side only: the chart page receives
// the results, never this code (see lib/chart/build.ts).
import { crossover, crossunder, ema, highest, rsi, sma, type Series } from "./pine";
import type { Candles } from "./types";

export const CHANNEL_LENGTH = 128;

/** Volume candle colour keys; the chart maps them to the indicator's colours. */
export type VolumeKey = "highUp" | "highDn" | "normUp" | "normDn" | "lowUp" | "lowDn";

export interface LuxBoomResult {
  ema10: Series;
  ema20: Series;
  ema50: Series;
  ema200: Series;
  /** MACD line (EMA 12 − EMA 26): its sign sets the dot shade (below 0 = dark). */
  macd: Series;
  greenDot: boolean[];
  redDot: boolean[];
  /** First positive candle after the latest Green Dot that closes above that Green Dot's high. */
  breakout: boolean[];
  /** For each breakout, the Green Dot bar it broke out from (else -1). */
  breakoutFrom: number[];
  /** Latest Green Dot (line at its high) and Red Dot (line at its low), each extended right. */
  greenLine: { index: number; price: number } | null;
  redLine: { index: number; price: number } | null;
  goldenCross: boolean[];
  /** Volume colour per candle (null while the 21-bar average isn't ready). */
  volumeKey: (VolumeKey | null)[];
  /** Up / down direction used for volume colours and A / Y / Q marks (doji: vs previous close). */
  barUp: boolean[];
  /** Volume records: A (all loaded history), Y (252 bars), Q (63 bars). */
  ayq: ("A" | "Y" | "Q" | null)[];
  /** Deviation channel over the last 128 closes, fitted on the latest bar. */
  channel: { from: number; to: number; start: number; end: number; sd: number } | null;
}

export function luxboom(c: Candles): LuxBoomResult {
  const { open, high, low, close, volume } = c;
  const n = close.length;

  const ema10 = ema(close, 10);
  const ema20 = ema(close, 20);
  const ema50 = ema(close, 50);
  const ema200 = ema(close, 200);

  // Signal engine: MACD (12, 26) against its 9-bar SMA.
  const e12 = ema(close, 12);
  const e26 = ema(close, 26);
  const macd = e12.map((v, i) => v - e26[i]);
  const signal = sma(macd, 9);
  const greenDot = crossover(macd, signal);
  const redDot = crossunder(macd, signal);

  // Breakout: the first positive candle after the latest Green Dot whose close is above that dot's high.
  const breakout = new Array<boolean>(n).fill(false);
  const breakoutFrom = new Array<number>(n).fill(-1);
  let dotHigh = NaN;
  let dotBar = -1;
  let broken = false;
  let greenLine: LuxBoomResult["greenLine"] = null;
  let redLine: LuxBoomResult["redLine"] = null;
  for (let i = 0; i < n; i++) {
    if (greenDot[i]) {
      dotHigh = high[i];
      dotBar = i;
      broken = false;
      greenLine = { index: i, price: high[i] };
    }
    if (redDot[i]) redLine = { index: i, price: low[i] };
    if (!Number.isNaN(dotHigh) && !broken && i > dotBar && close[i] > dotHigh && close[i] > open[i]) {
      breakout[i] = true;
      breakoutFrom[i] = dotBar;
      broken = true;
    }
  }

  const goldenCross = crossover(ema50, ema200);

  // Volume candles: 21-bar average; above 1.5x high, 0.5x to 1.5x normal, below 0.5x low.
  const vA = sma(volume, 21);
  const barUp = close.map((cl, i) =>
    cl > open[i] ? true : cl < open[i] ? false : cl >= (i > 0 && !Number.isNaN(close[i - 1]) ? close[i - 1] : cl),
  );
  const volumeKey = volume.map((v, i): VolumeKey | null => {
    const avg = vA[i];
    if (Number.isNaN(avg) || Number.isNaN(v)) return null;
    const up = barUp[i];
    if (v > avg * 1.5) return up ? "highUp" : "highDn";
    if (v >= avg * 0.5) return up ? "normUp" : "normDn";
    return up ? "lowUp" : "lowDn";
  });

  // A / Y / Q volume records.
  const qLen = 63;
  const qHigh = highest(volume, qLen);
  const yHigh = highest(volume, 252);
  const ayq: LuxBoomResult["ayq"] = new Array(n).fill(null);
  let aHigh = NaN;
  for (let i = 0; i < n; i++) {
    const v = volume[i];
    const prevAHigh = aHigh;
    aHigh = Number.isNaN(aHigh) ? v : Math.max(aHigh, Number.isNaN(v) ? 0 : v);
    const prevV = i > 0 ? volume[i - 1] : NaN;
    const isQ = v >= qHigh[i] * 0.999 && prevV < qHigh[i];
    const isY = v >= yHigh[i] * 0.999 && prevV < yHigh[i];
    const isA = i >= qLen && !Number.isNaN(prevAHigh) && v > prevAHigh;
    ayq[i] = isA ? "A" : isY ? "Y" : isQ ? "Q" : null;
  }

  return {
    ema10, ema20, ema50, ema200, macd, greenDot, redDot, breakout, breakoutFrom,
    greenLine, redLine, goldenCross, volumeKey, barUp, ayq,
    channel: deviationChannel(close),
  };
}

/** The 128-bar linear regression channel as Pine draws it on the last bar (scanner's channel()). */
export function deviationChannel(close: Series, length = CHANNEL_LENGTH): LuxBoomResult["channel"] {
  const n = close.length;
  if (n < length) return null;
  const ys: number[] = [];
  for (let i = 0; i < length; i++) ys.push(close[n - 1 - i]); // x = 1 is the latest close
  if (ys.some((y) => Number.isNaN(y))) return null;
  const len = length;
  const sumX = (len * (len + 1)) / 2;
  const sumX2 = (len * (len + 1) * (2 * len + 1)) / 6;
  let sumY = 0;
  let sumXY = 0;
  ys.forEach((y, i) => {
    sumY += y;
    sumXY += y * (i + 1);
  });
  const slope = (len * sumXY - sumX * sumY) / (len * sumX2 - sumX * sumX);
  const latest = sumY / len - (slope * sumX) / len + slope;
  let resid = 0;
  ys.forEach((y, i) => {
    resid += (y - (latest + slope * i)) ** 2;
  });
  const sd = Math.sqrt(resid / (len - 1));
  return { from: n - length, to: n - 1, start: latest + slope * (len - 1), end: latest, sd };
}

export interface InfoValues {
  /** Average daily range %, last 14 completed daily candles (today left out). */
  adr: number | null;
  rsi: number | null;
  /** % from the 52-week high (highest daily high of the last 252 sessions, today included). */
  fromHigh52: number | null;
  high52: number | null;
  /** % distance of the close from the chart timeframe's EMA 10. */
  ema10Dist: number | null;
}

const fin = (v: number) => (Number.isFinite(v) ? v : null);

/** Info table values. `daily` gives ADR and the 52-week high; `chart` (daily or weekly) gives RSI and EMA 10. */
export function infoValues(daily: Candles, chart: Candles, boom: LuxBoomResult): InfoValues {
  const n = daily.close.length;
  let adr: number | null = null;
  if (n >= 15) {
    let s = 0;
    let ok = 0;
    for (let i = n - 15; i < n - 1; i++) {
      const h = daily.high[i];
      const l = daily.low[i];
      if (Number.isFinite(h) && Number.isFinite(l) && l > 0) {
        s += h / l;
        ok++;
      }
    }
    adr = ok === 14 ? (s / 14 - 1) * 100 : null;
  }
  const highs = daily.high.slice(-252).filter(Number.isFinite);
  const high52 = highs.length ? Math.max(...highs) : NaN;
  const last = daily.close[n - 1];
  const r = rsi(chart.close, 14);
  const cl = chart.close[chart.close.length - 1];
  const e10 = boom.ema10[boom.ema10.length - 1];
  return {
    adr,
    rsi: fin(r[r.length - 1]),
    high52: fin(high52),
    fromHigh52: high52 > 0 ? fin(((last - high52) / high52) * 100) : null,
    ema10Dist: fin(((cl - e10) / e10) * 100),
  };
}
