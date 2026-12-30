"use server";

import { chartAccess, chartAdmin, demoChart, loadChart, loadMinis, loadMoverMini, loadReplay, replayAccess, SYMBOL_RE } from "@/lib/chart/build";
import type { ChartPayload } from "@/lib/chart/payload";
import { isDemo } from "@/lib/config";
import { cleanAverage, lineAverage, type LineAverage } from "@/lib/chart/dvrs";
import { cleanSqueeze, squeeze, type SqueezeParams } from "@/lib/chart/squeeze";
import { cleanTight, tight, type Tight, type TightParams } from "@/lib/chart/tight";
import { line } from "@/lib/chart/compose";
import { anchoredVwap, volumeProfile, type Bars, type Profile } from "@/lib/chart/volume-tools";
import { MINI_BATCH, toMini, type MiniChart } from "@/lib/chart/mini";

/**
 * A stock's chart for switching in place (the footer wheel, the side list, the search, 1D / 1W),
 * with the same checks as the chart page: members only, LuxChart switched on, the hourly limit.
 */
export async function chartData(
  exchangeIn: string,
  symbolIn: string,
  tfIn: string,
  /** The whole history (scrolled back past the usual three years). */
  full = false,
  /** The index LuxRS compares against (lib/rs.ts CHART_RS_BENCHMARKS); the scan's benchmark if unset. */
  compareWith?: string,
): Promise<{ ok: true; payload: ChartPayload } | { ok: false; reason: "off" | "limited" | "none" | "bad" }> {
  const exchange = String(exchangeIn).toUpperCase();
  const symbol = String(symbolIn).toUpperCase();
  const tf = tfIn === "W" ? "W" : tfIn === "M" ? "M" : "D";
  if (exchange === "MKT") return marketData(symbol, String(tfIn));
  if ((exchange !== "NSE" && exchange !== "BSE") || !SYMBOL_RE.test(symbol)) return { ok: false, reason: "bad" };
  if (isDemo) return { ok: true, payload: demoChart(exchange, symbol, tf, full === true) };
  const access = await chartAccess(full === true ? undefined : `${exchange}:${symbol}:${tf}`);
  if (access !== "ok") return { ok: false, reason: access };
  const payload = await loadChart(exchange, symbol, tf, full === true, typeof compareWith === "string" ? compareWith : undefined);
  return payload ? { ok: true, payload } : { ok: false, reason: "none" };
}

/**
 * Bar replay: the chart as it stood when the bar before `until` (epoch ms) closed, every indicator
 * worked out on those candles only (no peeking ahead). Same access rules as the chart, with its own
 * allowance (a replay steps through many bars).
 */
export async function chartReplay(
  exchangeIn: string,
  symbolIn: string,
  tfIn: string,
  until: number,
  full = false,
  compareWith?: string,
): Promise<{ ok: true; payload: ChartPayload } | { ok: false; reason: "off" | "limited" | "none" | "bad" }> {
  const exchange = String(exchangeIn).toUpperCase();
  const symbol = String(symbolIn).toUpperCase();
  const tf = tfIn === "W" ? "W" : tfIn === "M" ? "M" : "D";
  if ((exchange !== "NSE" && exchange !== "BSE") || !SYMBOL_RE.test(symbol) || !Number.isFinite(until)) return { ok: false, reason: "bad" };
  if (isDemo) return { ok: true, payload: demoChart(exchange, symbol, tf, full === true, until) };
  const access = await replayAccess();
  if (access !== "ok") return { ok: false, reason: access };
  const payload = await loadReplay(exchange, symbol, tf, until, full === true, typeof compareWith === "string" ? compareWith : undefined);
  return payload ? { ok: true, payload } : { ok: false, reason: "none" };
}

/**
 * Markets (Bitcoin, gold): candles from Binance, indicators worked out here, nothing stored. Members only
 * (the middleware has checked this request), with no hourly count: the chart asks again each minute.
 */
async function marketData(symbol: string, tfIn: string): Promise<{ ok: true; payload: ChartPayload } | { ok: false; reason: "off" | "limited" | "none" | "bad" }> {
  const { isMarket, loadMarket } = await import("@/lib/chart/markets");
  const { isIntraday } = await import("@/lib/chart/types");
  if (!isMarket(symbol)) return { ok: false, reason: "bad" };
  const tf = isIntraday(tfIn) || tfIn === "D" || tfIn === "W" || tfIn === "M" ? tfIn : "15";
  if (!isDemo) {
    const { createClient } = await import("@/lib/supabase/server");
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    if (!data?.claims?.sub) return { ok: false, reason: "off" };
    // The same member check as stock charts (an approved, current member on their live session, and
    // LuxChart switched on; admins always), without the hourly limit: a live market chart refreshes
    // itself every minute. If the database can't answer, it stays as it was (signed in is enough).
    const [{ data: member, error: memberError }, { data: on, error: onError }, { data: me }] = await Promise.all([
      supabase.rpc("is_member"),
      supabase.rpc("luxchart_on"),
      supabase.from("profiles").select("is_admin").eq("id", data.claims.sub).maybeSingle(),
    ]);
    if (!(me as { is_admin?: boolean } | null)?.is_admin) {
      if (!memberError && member === false) return { ok: false, reason: "off" };
      if (!onError && on === false) return { ok: false, reason: "off" };
    }
  }
  const payload = await loadMarket(symbol, tf).catch(() => null);
  return payload ? { ok: true, payload } : { ok: false, reason: "none" };
}

/**
 * The screener's grid: small charts for a handful of stocks at once (only those scrolled into view).
 * Same checks as the chart page; a batch counts once towards the hourly limit.
 */
export async function miniCharts(
  exchangeIn: string,
  symbolsIn: string[],
  tfIn: string,
): Promise<{ ok: true; charts: MiniChart[] } | { ok: false; reason: "off" | "limited" | "bad" }> {
  const exchange = String(exchangeIn).toUpperCase();
  const tf = tfIn === "W" ? "W" : "D";
  if (exchange !== "NSE" && exchange !== "BSE") return { ok: false, reason: "bad" };
  if (!Array.isArray(symbolsIn)) return { ok: false, reason: "bad" };
  const symbols = [...new Set(symbolsIn.map((s) => String(s).toUpperCase()))].filter((s) => SYMBOL_RE.test(s)).slice(0, MINI_BATCH);
  if (!symbols.length) return { ok: true, charts: [] };
  if (!isDemo) {
    const access = await chartAccess();
    if (access !== "ok") return { ok: false, reason: access };
  }
  const [loaded, channel] = await Promise.all([isDemo ? symbols.map((s) => toMini(demoChart(exchange, s, tf))) : loadMinis(exchange, symbols, tf), miniLuxSuperOn()]);
  const charts = (loaded as (MiniChart | null)[]).filter((p): p is MiniChart => !!p);
  // Admin → Settings → Charts: LuxSuper's channel in the small charts, for everyone or no one.
  return { ok: true, charts: channel ? charts : charts.map((m) => ({ ...m, sh: undefined, sl: undefined })) };
}

/**
 * Big movers cards (Model Book): each as LuxBoom's small chart looked around its own day. Only the days on the
 * scanner's shelf can be asked for, and only by members (the same check as the other small charts).
 */
export async function moverCharts(idsIn: string[]): Promise<{ ok: true; charts: Record<string, MiniChart> } | { ok: false }> {
  const ids = [...new Set((Array.isArray(idsIn) ? idsIn : []).map(String))].filter((s) => /^[a-z0-9-]{1,40}$/i.test(s)).slice(0, MINI_BATCH);
  if (!ids.length) return { ok: true, charts: {} };
  let shelf: { id: string; exchange: string; symbol: string; day: string }[];
  if (isDemo) {
    const { listMovers, MOVER } = await import("@/lib/model-book");
    shelf = (await listMovers(true)).map((m) => ({ ...m, id: m.id.slice(MOVER.length) })).filter((m) => ids.includes(m.id));
  } else {
    if ((await chartAccess()) !== "ok") return { ok: false };
    const { createClient } = await import("@/lib/supabase/server");
    const { data } = await (await createClient()).from("big_movers").select("id,exchange,symbol,day").in("id", ids);
    shelf = (data ?? []) as typeof shelf;
  }
  const channel = await miniLuxSuperOn();
  const made = await Promise.all(
    shelf.map(async (m) => {
      const chart = await loadMoverMini(m.exchange === "BSE" ? "BSE" : "NSE", m.symbol, m.day).catch(() => null);
      return chart ? ([m.id, channel ? chart : { ...chart, sh: undefined, sl: undefined }] as const) : null;
    }),
  );
  return { ok: true, charts: Object.fromEntries(made.filter((x) => x !== null)) };
}

/** The admin's "LuxSuper channel in the small charts" switch (on unless switched off). */
async function miniLuxSuperOn(): Promise<boolean> {
  if (isDemo) return true;
  const { createClient } = await import("@/lib/supabase/server");
  const { data } = await (await createClient()).from("settings").select("value").eq("key", "mini_luxsuper").maybeSingle();
  return (data as { value?: unknown } | null)?.value !== false;
}

/**
 * TTM Squeeze with a member's own inputs, on the candles their chart already shows (the default
 * inputs come with the chart itself). Same access rules as the chart.
 */
export async function squeezeFor(
  candles: { high: number[]; low: number[]; close: number[] },
  params: Partial<SqueezeParams>,
): Promise<{ ok: true; sqz: { mom: (number | null)[]; col: string; dot: string } } | { ok: false }> {
  const ok = (a: unknown): a is number[] => Array.isArray(a) && a.length <= 20_000 && a.every((v) => typeof v === "number" && Number.isFinite(v));
  if (!candles || !ok(candles.high) || !ok(candles.low) || !ok(candles.close)) return { ok: false };
  if (candles.high.length !== candles.close.length || candles.low.length !== candles.close.length) return { ok: false };
  if (!isDemo && (await chartAccess()) !== "ok") return { ok: false };
  const s = squeeze(candles, cleanSqueeze(params));
  return { ok: true, sqz: { mom: line(s.mom), col: s.col, dot: s.dot } };
}

/** Tight pivots on the candles a chart already shows. Admins only for now, so the chart itself never carries them. */
export async function tightFor(candles: { high: number[]; low: number[]; close: number[] }, params: Partial<TightParams>): Promise<{ ok: true; tight: Tight } | { ok: false }> {
  const ok = (a: unknown): a is number[] => Array.isArray(a) && a.length <= 20_000 && a.every((v) => typeof v === "number" && Number.isFinite(v));
  if (!candles || !ok(candles.high) || !ok(candles.low) || !ok(candles.close)) return { ok: false };
  if (candles.high.length !== candles.close.length || candles.low.length !== candles.close.length) return { ok: false };
  if (!isDemo && !(await chartAdmin())) return { ok: false };
  return { ok: true, tight: tight(candles, cleanTight(params)) };
}

/** DVRS with a member's own average, on the line their chart already shows. Same access rules as the chart. */
export async function dvrsAverageFor(
  rs: (number | null)[],
  average: Partial<LineAverage>,
): Promise<{ ok: true; dvrs: { avg: (number | null)[]; up: number[]; down: number[]; bg: string; ts: number | null } } | { ok: false }> {
  if (!Array.isArray(rs) || rs.length > 20_000 || !rs.every((v) => v === null || (typeof v === "number" && Number.isFinite(v)))) return { ok: false };
  if (!isDemo && (await chartAccess()) !== "ok") return { ok: false };
  const a = lineAverage(rs.map((v) => v ?? NaN), cleanAverage(average));
  const at = (flags: boolean[]) => flags.flatMap((f, i) => (f ? [i] : []));
  return { ok: true, dvrs: { avg: line(a.avg), up: at(a.up), down: at(a.down), bg: a.bg, ts: a.ts } };
}

/**
 * The drawing tools Anchored VWAP and the volume profiles: their sums on the candles the member's
 * chart shows (from the anchor, or between the two chosen bars). Same access rules as the chart.
 */
export async function volumeToolFor(
  kind: "vwap" | "profile",
  bars: Bars,
  rows = 24,
): Promise<{ ok: true; vwap?: { vwap: number[]; sd: number[] }; profile?: Profile | null } | { ok: false }> {
  const ok = (a: unknown): a is number[] => Array.isArray(a) && a.length >= 1 && a.length <= 20_000 && a.every((v) => typeof v === "number" && Number.isFinite(v));
  if (!bars || !ok(bars.open) || !ok(bars.high) || !ok(bars.low) || !ok(bars.close) || !ok(bars.volume)) return { ok: false };
  const n = bars.close.length;
  if ([bars.open, bars.high, bars.low, bars.volume].some((a) => a.length !== n)) return { ok: false };
  if (!isDemo && (await chartAccess()) !== "ok") return { ok: false };
  if (kind === "vwap") {
    const r = anchoredVwap(bars);
    const round = (a: number[]) => a.map((v) => Number(v.toPrecision(7)));
    return { ok: true, vwap: { vwap: round(r.vwap), sd: round(r.sd) } };
  }
  const nRows = Number.isFinite(rows) ? Math.min(200, Math.max(4, Math.round(rows))) : 24;
  return { ok: true, profile: volumeProfile(bars, nRows) };
}

/**
 * Earnings dates for the chart's E markers (supabase/earnings.sql): past results days and the next
 * expected one, as epoch ms (UTC midnight). Members only: the table's own rule refuses anyone else.
 * Empty before the table exists.
 */
/** Splits and bonuses for the chart's S markers: ex-date (UTC ms) and new shares per old one. Members only. */
export async function splitsFor(exchangeIn: string, symbolIn: string): Promise<{ t: number; ratio: number }[]> {
  const exchange = String(exchangeIn).toUpperCase();
  const symbol = String(symbolIn).toUpperCase();
  if ((exchange !== "NSE" && exchange !== "BSE") || !SYMBOL_RE.test(symbol)) return [];
  const ms = (day: string) => Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)));
  if (isDemo) {
    // A sample: a 1:1 bonus (2 for 1) and a 5-for-1 split.
    return [
      { t: Date.UTC(2026, 2, 16), ratio: 2 },
      { t: Date.UTC(2026, 5, 15), ratio: 5 },
    ];
  }
  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { data, error } = await supabase.from("splits").select("day, ratio").eq("exchange", exchange).eq("symbol", symbol).order("day").limit(100);
  if (error || !data) return [];
  return (data as { day: string; ratio: number }[]).map((r) => ({ t: ms(r.day), ratio: Number(r.ratio) }));
}

export async function earningsFor(exchangeIn: string, symbolIn: string): Promise<{ past: number[]; next: number | null }> {
  const none = { past: [], next: null };
  const exchange = String(exchangeIn).toUpperCase();
  const symbol = String(symbolIn).toUpperCase();
  if ((exchange !== "NSE" && exchange !== "BSE") || !SYMBOL_RE.test(symbol)) return none;
  const ms = (day: string) => Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)));
  if (isDemo) {
    // A sample: one results day a quarter for three years, and the next one six weeks out.
    const end = Date.UTC(2026, 10, 20);
    const past = Array.from({ length: 12 }, (_, k) => end - (k * 91 + 30) * 86_400_000);
    return { past, next: end + 42 * 86_400_000 };
  }
  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { data, error } = await supabase.from("earnings").select("day, upcoming").eq("exchange", exchange).eq("symbol", symbol).order("day").limit(40);
  if (error || !data) return none;
  const rows = data as { day: string; upcoming: boolean }[];
  const up = rows.find((r) => r.upcoming);
  return { past: rows.filter((r) => !r.upcoming).map((r) => ms(r.day)), next: up ? ms(up.day) : null };
}
