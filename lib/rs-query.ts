"use client";

import { parseOrder } from "@/lib/ema";
import { FLAG_COLUMN, type RsFilters, type RsMeta, type RsRow, type ScoreFilter } from "@/lib/rs";
import { withSignalAdr } from "@/lib/signal-adr";
import { sampleRs } from "@/lib/sample-rs";
import { createClient } from "@/lib/supabase/client";
import type { Exchange, Timeframe } from "@/lib/types";

/** Rows past this are left out; the screen says so. */
export const RS_LIMIT = 3000;

const COLUMNS =
  "symbol, name, day, ts, ms, rs_nh, rs_before, bg, bg_started, trend_up, strong_bull, close, day_change, market_change, from_high52, rvol, rsi, ema_order, ltp";

type DbRow = {
  symbol: string;
  name: string | null;
  day: string;
  ts: number | null;
  ms: number | null;
  rs_nh: boolean;
  rs_before: boolean;
  bg: boolean;
  bg_started: boolean;
  trend_up: boolean;
  strong_bull: boolean;
  close: number | null;
  day_change: number | null;
  market_change: number | null;
  from_high52: number | null;
  rvol: number | null;
  rsi: number | null;
  adr_pct?: number | null;
  ema_order: string | null;
  ltp: number | null;
};

const num = (v: unknown) => (v == null || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);

function toRow(exchange: Exchange, r: DbRow): RsRow {
  return {
    exchange,
    symbol: r.symbol,
    name: r.name ?? r.symbol,
    day: r.day,
    ts: num(r.ts),
    ms: num(r.ms),
    rsNh: Boolean(r.rs_nh),
    rsBefore: Boolean(r.rs_before),
    bg: Boolean(r.bg),
    bgStarted: Boolean(r.bg_started),
    trendUp: Boolean(r.trend_up),
    strongBull: Boolean(r.strong_bull),
    close: num(r.close),
    dayChange: num(r.day_change),
    marketChange: num(r.market_change),
    fromHigh52: num(r.from_high52),
    rvol: num(r.rvol),
    rsi: num(r.rsi),
    adrPct: num(r.adr_pct),
    emaOrder: parseOrder(r.ema_order),
    ltp: num(r.ltp),
  };
}

/** Whether a value passes a Trend Score / Momentum Score filter. */
export function scorePasses(v: number | null, f: ScoreFilter) {
  if (f.mode === "any") return true;
  if (v == null) return false;
  return f.mode === "min" ? v >= f.min : v >= f.min && v <= f.max;
}

/** The same filters, for rows already in hand (demo data). */
export function rowPasses(r: RsRow, f: RsFilters) {
  return scorePasses(r.ts, f.ts) && scorePasses(r.ms, f.ms) && f.flags.every((flag) => r[flag]);
}

export type RsResult = { rows: RsRow[]; meta: RsMeta | null; truncated: boolean };

/** The exchange's RS readings that pass the filters, newest session first, filtered in the database. */
/** `fno`: when given, only these symbols (the FnO filter). */
/** `timeframe`: "D" reads rs_daily, "W" rs_weekly (weekly candles). */
export async function fetchRs(
  exchange: Exchange,
  filters: RsFilters,
  demo: boolean,
  fno: string[] | null = null,
  timeframe: Timeframe = "D",
): Promise<RsResult> {
  if (demo) {
    const { rows, meta } = sampleRs(exchange);
    const only = fno ? new Set(fno) : null;
    const passing = rows.filter((r) => rowPasses(r, filters) && (!only || only.has(r.symbol)));
    return { rows: passing, meta, truncated: false };
  }

  const supabase = createClient();
  // The database returns at most 1,000 rows per request, so RS_LIMIT rows are read in parallel pages.
  const page = (i: number, columns = `${COLUMNS}, adr_pct`) => {
    let query = supabase.from(timeframe === "W" ? "rs_weekly" : "rs_daily").select(columns).eq("exchange", exchange);
    for (const flag of filters.flags) query = query.eq(FLAG_COLUMN[flag], true);
    if (fno) query = query.in("symbol", fno.length ? fno : ["-"]);
    for (const [column, f] of [
      ["ts", filters.ts],
      ["ms", filters.ms],
    ] as const) {
      if (f.mode === "min") query = query.gte(column, f.min);
      else if (f.mode === "between") query = query.gte(column, f.min).lte(column, f.max);
    }
    return query
      .order("day", { ascending: false })
      .order("ts", { ascending: false, nullsFirst: false })
      .order("symbol", { ascending: true })
      .range(i * 1000, i * 1000 + 999);
  };
  let [pages, metaResult] = await Promise.all([
    Promise.all(Array.from({ length: Math.ceil(RS_LIMIT / 1000) }, (_, i) => page(i))),
    supabase.from("rs_meta").select("updated_at, status, benchmark, benchmark_name, as_of").eq("exchange", exchange).maybeSingle(),
  ]);
  // Before supabase/adr-columns.sql there's no adr_pct column: read again without it.
  if (pages.some((p) => p.error && /adr_pct/.test(p.error.message))) {
    pages = await Promise.all(Array.from({ length: Math.ceil(RS_LIMIT / 1000) }, (_, i) => page(i, COLUMNS)));
  }
  const failed = pages.find((p) => p.error);
  if (failed) throw failed.error;
  const result = { data: pages.flatMap((p) => p.data ?? []) };
  if (metaResult.error) throw metaResult.error;

  const m = metaResult.data as
    | { updated_at: string; status: RsMeta["status"]; benchmark: string | null; benchmark_name: string | null; as_of: string | null }
    | null;
  const rows = await withSignalAdr(exchange, ((result.data ?? []) as unknown as DbRow[]).map((r) => toRow(exchange, r)));
  return {
    rows,
    meta: m ? { updatedAt: m.updated_at, status: m.status, benchmark: m.benchmark, benchmarkName: m.benchmark_name, asOf: m.as_of } : null,
    truncated: rows.length >= RS_LIMIT,
  };
}
