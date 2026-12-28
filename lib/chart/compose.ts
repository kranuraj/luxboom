import "server-only";
// Candles in, the chart's finished results out: pure functions, used only by the server (build.ts) and
// the unit tests. The browser never receives this file.
import { infoValues, luxboom } from "./luxboom";
import { atr, pac } from "./pac";
import { avwap } from "./avwap";
import { aura } from "./aura";
import { stageAnalysis } from "./stage";
import { alignBenchmark, luxrs } from "./luxrs";
import { luxvol, volStats } from "./luxvol";
import { dvrs } from "./dvrs";
import { patterns } from "./patterns";
import { rsi } from "./rsi";
import { squeeze } from "./squeeze";
import type { ChartPayload, Exchange, Num } from "./payload";
import type { Candles, Timeframe } from "./types";
import { toMonthly, toWeekly } from "./weekly";

/** Marker spacing as in the indicator: 40% of the candle range, at least 5 ticks. */
const TICK = 0.05;
const DOT_GAP = 0.4;

const num = (v: number): Num => (Number.isFinite(v) ? v : null);
/** Plotted lines: 7 significant digits is far below a pixel and keeps the page small. */
export const line = (s: number[]): Num[] => s.map((v) => (Number.isFinite(v) ? Number(v.toPrecision(7)) : null));
const at = (flags: boolean[]) => flags.flatMap((f, i) => (f ? [i] : []));

const VOL_CODE: Record<string, string> = { up: "u", down: "d", low: "l", pocket: "p", dry: "y", lowest: "w" };

/** All indicator results for one stock, from its daily candles (and the benchmark's closes). */
export function buildPayload(
  meta: { exchange: Exchange; symbol: string; name: string | null; updatedAt: string | null; benchmark: string | null; /** Latest RS Rating (1–99) from the RS scan. */ rsRating?: number | null; rsRatings?: (number | null)[] | null },
  daily: Candles,
  bench: { time: number[]; close: number[] } | null,
  tf: Timeframe,
  /** Daily candles for the info table and volume stats when `daily` holds intraday candles (Markets). */
  infoDaily: Candles = daily,
): ChartPayload {
  const { rsRating, rsRatings, ...about } = meta;
  const chart = tf === "W" ? toWeekly(daily) : tf === "M" ? toMonthly(daily) : daily;
  const { high, low } = chart;
  const boom = luxboom(chart);
  const gap = (i: number) => Math.max(Math.max(high[i] - low[i], TICK) * DOT_GAP, TICK * 5);

  let rs: ChartPayload["rs"] = null;
  let dv: ChartPayload["dvrs"] = null;
  if (bench && bench.time.length) {
    const aligned = alignBenchmark(chart.time, bench.time, bench.close);
    // RS new highs look back one year: 252 sessions, 52 weeks or 12 months.
    const year = tf === "W" ? 52 : tf === "M" ? 12 : 252;
    const r = luxrs(chart, aligned, year);
    const last = chart.close.length - 1;
    // The RS line is price ÷ benchmark, often a tiny number (0.00034): shown ×10ⁿ so it reads
    // between 1 and 100 (3.40), which keeps its scale narrow. Only its level changes, not its shape.
    const factor = (s: number[]) => {
      const latest = [...s].reverse().find((v) => Number.isFinite(v) && v > 0);
      return latest ? 10 ** -Math.floor(Math.log10(latest)) : 1;
    };
    const k = factor(r.rs);
    const scaled = (s: number[], by = k) => s.map((v) => v * by);
    const d = dvrs(chart.close, aligned, year);
    const lastRs = d.rs[last];
    const rating = rsRating ?? null;
    // The latest value reads as the RS Rating; the line's shape doesn't change.
    const kd = rating && Number.isFinite(lastRs) ? rating / lastRs : factor(d.rs);
    dv = {
      rs: line(scaled(d.rs, kd)),
      avg: line(scaled(d.avg, kd)),
      up: at(d.up),
      down: at(d.down),
      bg: d.bg,
      ts: d.ts,
      ms: d.ms,
      newHigh: at(d.newHigh),
      beforePrice: at(d.beforePrice),
      rating,
      ratings: rsRatings?.length === 5 ? rsRatings : null,
    };
    rs = {
      rs: line(scaled(r.rs)),
      fast: line(scaled(r.fastMa)),
      slow: line(scaled(r.slowMa)),
      trend: line(r.trend),
      bullCross: at(r.bullishCross),
      bearCross: at(r.bearishCross),
      newHigh: at(r.rsNewHigh),
      beforePrice: at(r.rsBeforePrice),
      table: {
        ts: num(r.trend[last]),
        ms: num(r.momentum[last]),
        market: num(r.marketChange[last]),
        stock: num(r.stockChange[last]),
        newHigh: r.rsNewHigh[last],
        beforePrice: r.rsBeforePrice[last],
      },
    };
  }

  const vol = luxvol(chart);
  const r14 = rsi(chart);
  const sq = squeeze(chart);
  const keyCode = (k: string | null) => (k ? k.slice(0, 1).toUpperCase() + (k.endsWith("Up") ? "u" : "d") : "");

  return {
    ...about,
    tf,
    candles: chart,
    boom: {
      ema: [line(boom.ema10), line(boom.ema20), line(boom.ema50), line(boom.ema200)],
      // Half the width of each average's cloud: half of the 14-bar average true range.
      cloud: line(atr(chart, 14).map((v) => v / 2)),
      greenDots: at(boom.greenDot).map((i) => [i, boom.macd[i] < 0, low[i] - gap(i)]),
      redDots: at(boom.redDot).map((i) => [i, boom.macd[i] < 0, high[i] + gap(i)]),
      breakouts: at(boom.breakout).map((i) => [i, boom.breakoutFrom[i], low[i] - gap(i)]),
      greenLine: boom.greenLine,
      redLine: boom.redLine,
      golden: at(boom.goldenCross),
      volKey: boom.volumeKey.map(keyCode),
      ayq: boom.ayq.flatMap((m, i) => (m ? [[i, m, boom.barUp[i]] as [number, "A" | "Y" | "Q", boolean]] : [])),
      channel: boom.channel,
      // Momentum: the first day RSI (14) goes above 70; strength that has often carried on for weeks.
      momentum: r14.rsi.flatMap((v, i) => (i > 0 && v > 70 && !(r14.rsi[i - 1] > 70) ? [i] : [])),
    },
    pac: pac(chart),
    cp: patterns(chart),
    avwap: avwap(chart, at(boom.breakout), at(boom.greenDot)),
    aura: (() => { const a = aura(chart); return { hi: line(a.hi), lo: line(a.lo) }; })(),
    stage: stageAnalysis(daily, chart, tf, bench && bench.time.length ? alignBenchmark(daily.time, bench.time, bench.close) : null),
    info: infoValues(infoDaily, chart, boom),
    rs,
    dvrs: dv,
    rsi: { rsi: line(r14.rsi), ma: line(r14.ma) },
    sqz: { mom: line(sq.mom), col: sq.col, dot: sq.dot },
    vol: {
      sma: line(vol.sma),
      color: vol.color.map((c) => VOL_CODE[c]).join(""),
      high: vol.high.flatMap((h, i) => (h ? [[i, h] as [number, string]] : [])),
      low: vol.low.flatMap((l, i) => (l ? [[i, l] as [number, string]] : [])),
      stats: volStats(infoDaily, chart, vol),
    },
  };
}


/** loadMini's work on candles already loaded (tests compare it with the full chart's LuxBoom). */
export function miniFrom(exchange: Exchange, symbol: string, daily: Candles, tf: Timeframe, bench?: { time: number[]; close: number[] } | null): import("./mini").MiniSource {
  const chart = tf === "W" ? toWeekly(daily) : tf === "M" ? toMonthly(daily) : daily;
  const { high, low } = chart;
  const boom = luxboom(chart);
  const gap = (k: number) => Math.max(Math.max(high[k] - low[k], TICK) * DOT_GAP, TICK * 5);
  // LuxRS's green background (RS tab grid): only whether it is on, per bar.
  const against = bench && bench.time.length ? alignBenchmark(chart.time, bench.time, bench.close) : null;
  const year = tf === "W" ? 52 : tf === "M" ? 12 : 252;
  const rsBg = against ? luxrs(chart, against, year).bullBackground : undefined;
  return {
    exchange,
    symbol,
    candles: chart,
    rsBg,
    dvrsBg: against ? dvrs(chart.close, against, year).bg : undefined,
    aura: (() => { const a = aura(chart); return { hi: line(a.hi), lo: line(a.lo) }; })(),
    boom: {
      ema: [line(boom.ema10), line(boom.ema20), line(boom.ema50), line(boom.ema200)],
      greenDots: at(boom.greenDot).map((k) => [k, boom.macd[k] < 0, low[k] - gap(k)]),
      redDots: at(boom.redDot).map((k) => [k, boom.macd[k] < 0, high[k] + gap(k)]),
      breakouts: at(boom.breakout).map((k) => [k, boom.breakoutFrom[k], low[k] - gap(k)]),
      volKey: boom.volumeKey.map((k) => (k ? k.slice(0, 1).toUpperCase() + (k.endsWith("Up") ? "u" : "d") : "")),
    },
  };
}
