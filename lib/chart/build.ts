import "server-only";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { infoValues, luxboom } from "./luxboom";
import { pac } from "./pac";
import { alignBenchmark, luxrs } from "./luxrs";
import { luxvol, volStats } from "./luxvol";
import type { ChartPayload, Exchange, Num } from "./payload";
import { dayToTime, type Candles, type Timeframe } from "./types";
import { toMonthly, toWeekly } from "./weekly";

/** Marker spacing as in the indicator: 40% of the candle range, at least 5 ticks. */
const TICK = 0.05;
const DOT_GAP = 0.4;

const num = (v: number): Num => (Number.isFinite(v) ? v : null);
/** Plotted lines: 7 significant digits is far below a pixel and keeps the page small. */
const line = (s: number[]): Num[] => s.map((v) => (Number.isFinite(v) ? Number(v.toPrecision(7)) : null));
const at = (flags: boolean[]) => flags.flatMap((f, i) => (f ? [i] : []));

const VOL_CODE: Record<string, string> = { up: "u", down: "d", low: "l", pocket: "p", dry: "y", lowest: "w" };

/** All indicator results for one stock, from its daily candles (and the benchmark's closes). */
export function buildPayload(
  meta: { exchange: Exchange; symbol: string; name: string | null; updatedAt: string | null; benchmark: string | null },
  daily: Candles,
  bench: { time: number[]; close: number[] } | null,
  tf: Timeframe,
): ChartPayload {
  const chart = tf === "W" ? toWeekly(daily) : tf === "M" ? toMonthly(daily) : daily;
  const { high, low } = chart;
  const boom = luxboom(chart);
  const gap = (i: number) => Math.max(Math.max(high[i] - low[i], TICK) * DOT_GAP, TICK * 5);

  let rs: ChartPayload["rs"] = null;
  if (bench && bench.time.length) {
    const aligned = alignBenchmark(chart.time, bench.time, bench.close);
    // RS new highs look back one year: 252 sessions, 52 weeks or 12 months.
    const r = luxrs(chart, aligned, tf === "W" ? 52 : tf === "M" ? 12 : 252);
    const last = chart.close.length - 1;
    // The RS line is price ÷ benchmark, often a tiny number (0.00034): shown ×10ⁿ so it reads
    // between 1 and 100 (3.40), which keeps its scale narrow. Only its level changes, not its shape.
    const latest = [...r.rs].reverse().find((v) => Number.isFinite(v) && v > 0);
    const k = latest ? 10 ** -Math.floor(Math.log10(latest)) : 1;
    const scaled = (s: number[]) => s.map((v) => v * k);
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
  const keyCode = (k: string | null) => (k ? k.slice(0, 1).toUpperCase() + (k.endsWith("Up") ? "u" : "d") : "");

  return {
    ...meta,
    tf,
    candles: chart,
    boom: {
      ema: [line(boom.ema10), line(boom.ema20), line(boom.ema50), line(boom.ema200)],
      greenDots: at(boom.greenDot).map((i) => [i, boom.macd[i] < 0, low[i] - gap(i)]),
      redDots: at(boom.redDot).map((i) => [i, boom.macd[i] < 0, high[i] + gap(i)]),
      breakouts: at(boom.breakout).map((i) => [i, boom.breakoutFrom[i], low[i] - gap(i)]),
      greenLine: boom.greenLine,
      redLine: boom.redLine,
      golden: at(boom.goldenCross),
      volKey: boom.volumeKey.map(keyCode),
      ayq: boom.ayq.flatMap((m, i) => (m ? [[i, m, boom.barUp[i]] as [number, "A" | "Y" | "Q", boolean]] : [])),
      channel: boom.channel,
    },
    pac: pac(chart),
    info: infoValues(daily, chart, boom),
    rs,
    vol: {
      sma: line(vol.sma),
      color: vol.color.map((c) => VOL_CODE[c]).join(""),
      high: vol.high.flatMap((h, i) => (h ? [[i, h] as [number, string]] : [])),
      low: vol.low.flatMap((l, i) => (l ? [[i, l] as [number, string]] : [])),
      stats: volStats(daily, chart, vol),
    },
  };
}

// ── Loading ──────────────────────────────────────────────────────────────────

export const SYMBOL_RE = /^[A-Z0-9&._-]{1,40}$/;

type Row = { days: number[]; open: Num[]; high: Num[]; low: Num[]; close: Num[]; volume: Num[] };

/** Quarter rows → one candle series from `from` (epoch day) on. Missing prices drop the bar. */
function joinRows(rows: Row[], from = -Infinity): Candles {
  const c: Candles = { time: [], open: [], high: [], low: [], close: [], volume: [] };
  for (const r of rows) {
    r.days.forEach((d, k) => {
      const o = r.open[k], h = r.high[k], l = r.low[k], cl = r.close[k];
      if (d < from || o === null || h === null || l === null || cl === null) return;
      c.time.push(d * 86_400_000);
      c.open.push(o);
      c.high.push(h);
      c.low.push(l);
      c.close.push(cl);
      c.volume.push(r.volume[k] ?? NaN);
    });
  }
  return c;
}

/** The benchmark's closes, shared by every chart view on this server (see loadChart). */
const benchCache = new Map<string, { at: number; bench: { time: number[]; close: number[] } }>();
const BENCH_TTL_MS = 30 * 60 * 1000;

/** Live data: the stored candles, read with the member's own session (members-only rules apply). */
/** Chart opens a member may make per hour (1D / 1W switches and the quiet refresh count too). */
export const CHART_VIEWS_PER_HOUR = 150;

/**
 * Whether this visitor may open a chart now: "off" while the admin has switched LuxChart off
 * (admins can always open it), "limited" past the hourly limit, which stops a member scripting their
 * way through every stock's chart.
 */
export async function chartAccess(): Promise<"ok" | "off" | "limited"> {
  const { createClient } = await import("@/lib/supabase/server");
  const { rateLimit } = await import("@/lib/security");
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return "off";
  const [{ data: on, error }, { data: me }] = await Promise.all([
    supabase.rpc("luxchart_on"),
    supabase.from("profiles").select("is_admin").eq("id", auth.user.id).maybeSingle(),
  ]);
  if ((me as { is_admin?: boolean } | null)?.is_admin) return "ok";
  if (!error && on === false) return "off"; // before supabase/chart-links.sql is run: on
  return (await rateLimit("chart_view", auth.user.id, CHART_VIEWS_PER_HOUR, 60)) ? "ok" : "limited";
}

export async function loadChart(exchange: Exchange, symbol: string, tf: Timeframe): Promise<ChartPayload | null> {
  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const cols = "period, days, open, high, low, close, volume";
  const [{ data: meta }, { data: rows, error }, { data: named }] = await Promise.all([
    supabase.from("chart_meta").select("window_start, benchmark, updated_at").eq("exchange", exchange).maybeSingle(),
    supabase.from("chart_candles").select(cols).eq("exchange", exchange).eq("symbol", symbol).order("period"),
    supabase.from("signals").select("name").eq("exchange", exchange).eq("symbol", symbol).limit(1).maybeSingle(),
  ]);
  if (error) throw new Error(error.message);
  if (!rows?.length) return null;
  const from = meta?.window_start ? Math.floor(dayToTime(meta.window_start) / 86_400_000) : -Infinity;
  const daily = joinRows(rows as Row[], from);
  if (daily.close.length < 2) return null;

  // LuxRS compares against the benchmark the NSE scan used (BSE stocks too).
  let benchmark = meta?.benchmark ?? null;
  if (!benchmark) {
    const { data: nse } = await supabase.from("chart_meta").select("benchmark").eq("exchange", "NSE").maybeSingle();
    benchmark = nse?.benchmark ?? null;
  }
  let bench: { time: number[]; close: number[] } | null = null;
  if (benchmark) {
    // The same for every member and stock: kept in this server's memory until the next scan
    // (keyed by its update time), and only the closes are read. Saves most of a chart view's
    // database traffic.
    const key = `${benchmark}|${meta?.updated_at ?? ""}`;
    const hit = benchCache.get(key);
    if (hit && Date.now() - hit.at < BENCH_TTL_MS) bench = hit.bench;
    else {
      const { data: b } = await supabase.from("chart_candles").select("period, days, close").eq("exchange", "INDEX").eq("symbol", benchmark).order("period");
      if (b?.length) {
        // Closes only: the other prices stand in as the close (LuxRS uses just the close).
        bench = joinRows((b as { days: number[]; close: Num[] }[]).map((r) => ({ days: r.days, open: r.close, high: r.close, low: r.close, close: r.close, volume: [] })));
        benchCache.clear();
        benchCache.set(key, { at: Date.now(), bench });
      }
    }
  }
  let name = (named as { name?: string } | null)?.name ?? null;
  if (!name) {
    const { data: r } = await supabase.from("rs_daily").select("name").eq("exchange", exchange).eq("symbol", symbol).limit(1).maybeSingle();
    name = (r as { name?: string } | null)?.name ?? null;
  }
  return buildPayload({ exchange, symbol, name, updatedAt: meta?.updated_at ?? null, benchmark }, daily, bench, tf);
}

// ── Demo mode ────────────────────────────────────────────────────────────────

/** Demo: real candles from the test fixtures where there are some, otherwise a made-up series. */
export function demoChart(exchange: Exchange, symbol: string, tf: Timeframe): ChartPayload {
  const file = path.join(process.cwd(), "tests", "fixtures", "charts", `${symbol}.json`);
  type Fixture = {
    candles: { date: string[]; open: number[]; high: number[]; low: number[]; close: number[]; volume: number[] };
    benchmark?: { symbol: string; date: string[]; close: (number | null)[] };
  };
  let daily: Candles;
  let bench: { time: number[]; close: number[] } | null = null;
  let benchmark: string | null = "^CRSLDX";
  if (existsSync(file)) {
    const f = JSON.parse(readFileSync(file, "utf8")) as Fixture;
    daily = { ...f.candles, time: f.candles.date.map(dayToTime) };
    if (f.benchmark) {
      bench = { time: f.benchmark.date.map(dayToTime), close: f.benchmark.close.map((v) => v ?? NaN) };
      benchmark = f.benchmark.symbol;
    }
  } else {
    ({ daily, bench } = madeUp(symbol));
  }
  const last = new Date(daily.time[daily.time.length - 1]);
  return buildPayload(
    { exchange, symbol, name: `${symbol} (sample)`, updatedAt: new Date(last.getTime() + 14 * 3_600_000).toISOString(), benchmark },
    daily,
    bench,
    tf,
  );
}

/** A repeatable random walk (seeded by the symbol), about three years of weekdays. */
function madeUp(symbol: string) {
  let seed = [...symbol].reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const daily: Candles = { time: [], open: [], high: [], low: [], close: [], volume: [] };
  const bench = { time: [] as number[], close: [] as number[] };
  let px = 100 + rand() * 900;
  let idx = 20000;
  const end = Date.UTC(2026, 10, 20);
  for (let t = end - 3 * 365 * 86_400_000; t <= end; t += 86_400_000) {
    const dow = new Date(t).getUTCDay();
    if (dow === 0 || dow === 6) continue;
    const open = px * (1 + (rand() - 0.5) * 0.01);
    px = Math.max(5, px * (1 + (rand() - 0.48) * 0.04));
    idx *= 1 + (rand() - 0.49) * 0.012;
    daily.time.push(t);
    daily.open.push(open);
    daily.close.push(px);
    daily.high.push(Math.max(open, px) * (1 + rand() * 0.015));
    daily.low.push(Math.min(open, px) * (1 - rand() * 0.015));
    daily.volume.push(Math.round(50_000 + rand() * 200_000 * (rand() > 0.95 ? 4 : 1)));
    bench.time.push(t);
    bench.close.push(idx);
  }
  return { daily, bench };
}

/** The member's chart settings saved on their account (null before supabase/chart-settings.sql, or none yet). */
export async function loadChartSettings(): Promise<Record<string, string> | null> {
  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { data, error } = await supabase.from("chart_settings").select("settings").maybeSingle();
  if (error || !data) return null;
  const v = (data as { settings?: unknown }).settings;
  return v && typeof v === "object" ? (v as Record<string, string>) : null;
}
