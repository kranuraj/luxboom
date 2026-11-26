"use server";

import { chartAccess, demoChart, loadChart, loadReplay, replayAccess, SYMBOL_RE } from "@/lib/chart/build";
import type { ChartPayload } from "@/lib/chart/payload";
import { isDemo } from "@/lib/config";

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
  const access = await chartAccess();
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
    const { data } = await (await createClient()).auth.getClaims();
    if (!data?.claims?.sub) return { ok: false, reason: "off" };
  }
  const payload = await loadMarket(symbol, tf).catch(() => null);
  return payload ? { ok: true, payload } : { ok: false, reason: "none" };
}
