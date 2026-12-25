// RS tab: the database columns, row mapping and filtered page query, shared by the browser
// (lib/rs-query.ts) and the server's shared cache (lib/feeds-server.ts).
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseOrder } from "@/lib/ema";
import { DVRS_COLUMN, FLAG_COLUMN, RS_RATINGS, type RsFilters, type RsRow } from "@/lib/rs";
import type { Exchange, Timeframe } from "@/lib/types";

/** Rows past this are left out; the screen says so. */
export const RS_LIMIT = 3000;

export const COLUMNS =
  "symbol, name, day, ts, ms, rs_nh, rs_before, bg, bg_started, trend_up, strong_bull, close, day_change, market_change, from_high52, rvol, rsi, rsi70, ema_order, ltp";

/** DVRS's readings under LuxRS's names, so a row reads the same way whichever line it is from. */
const DVRS_COLUMNS =
  "symbol, name, day, ts:dv_ts, ms:dv_ms, rs_nh:dv_nh, rs_before:dv_before, bg:dv_green, bg_started:dv_started, line_up:dv_line_up, trend_up:dv_trend_up, strong_bull:dv_strong, close, day_change, market_change, from_high52, rvol, rsi, rsi70, ema_order, ltp, adr_pct, rs_rating, tt";

/** Columns added later, most recent last: a database without the newest is read without it. Weekly has no
 *  ratings per period and no RS days. */
export const extraColumns = (tf: Timeframe, line?: "dvrs") =>
  line === "dvrs"
    ? [tf === "W" ? DVRS_COLUMNS : `${DVRS_COLUMNS}, rs_ratings, rs_days`]
    : tf === "W"
    ? [`${COLUMNS}, adr_pct, rs_rating, tt`, COLUMNS]
    : [`${COLUMNS}, adr_pct, rs_rating, tt, rs_ratings, rs_days`, `${COLUMNS}, adr_pct, rs_rating, tt, rs_ratings`, `${COLUMNS}, adr_pct, rs_rating, tt`, COLUMNS];
export const missingColumn = (e: { message: string } | null) => Boolean(e && /adr_pct|rs_rating|rs_days|tt/.test(e.message));

export type DbRow = {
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
  line_up?: boolean | null;
  close: number | null;
  day_change: number | null;
  market_change: number | null;
  from_high52: number | null;
  rvol: number | null;
  rsi: number | null;
  rsi70?: boolean | null;
  adr_pct?: number | null;
  rs_rating?: number | null;
  rs_ratings?: (number | null)[] | null;
  rs_days?: number | null;
  tt?: boolean | null;
  ema_order: string | null;
  ltp: number | null;
};

const num = (v: unknown) => (v == null || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);

export function toRow(exchange: Exchange, r: DbRow): RsRow {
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
    lineUp: Boolean(r.line_up),
    close: num(r.close),
    dayChange: num(r.day_change),
    marketChange: num(r.market_change),
    fromHigh52: num(r.from_high52),
    rvol: num(r.rvol),
    rsi: num(r.rsi),
    rsi70: Boolean(r.rsi70),
    adrPct: num(r.adr_pct),
    rsRating: num(r.rs_rating),
    rsRatings: Array.isArray(r.rs_ratings) ? r.rs_ratings.map(num) : null,
    rsDays: num(r.rs_days),
    tt: Boolean(r.tt),
    emaOrder: parseOrder(r.ema_order),
    ltp: num(r.ltp),
  };
}

/** One page (1,000 rows) of the exchange's RS readings that pass the filters, newest session first. */
export function rsPage(supabase: SupabaseClient, exchange: Exchange, filters: RsFilters, fno: string[] | null, timeframe: Timeframe, i: number, columns: string) {
  let query = supabase.from(timeframe === "W" ? "rs_weekly" : "rs_daily").select(columns).eq("exchange", exchange);
  const dv = filters.line === "dvrs";
  for (const flag of filters.flags) {
    const column = dv ? DVRS_COLUMN[flag] : flag === "lineUp" ? null : FLAG_COLUMN[flag];
    if (column) query = query.eq(column, true);
  }
  if (fno) query = query.in("symbol", fno.length ? fno : ["-"]);
  for (const [column, f] of [
    [dv ? "dv_ts" : "ts", filters.ts],
    [dv ? "dv_ms" : "ms", filters.ms],
  ] as const) {
    if (f.mode === "min") query = query.gte(column, f.min);
    else if (f.mode === "between") query = query.gte(column, f.min).lte(column, f.max);
  }
  if (timeframe !== "W")
    for (const { key, at } of RS_RATINGS) {
      const min = filters.ratings?.[key];
      if (min != null) query = query.gte(key === "days" ? "rs_days" : key === "m12" ? "rs_rating" : `rs_ratings->${at}`, min);
    }
  return query
    .order("day", { ascending: false })
    .order(dv ? "dv_ts" : "ts", { ascending: false, nullsFirst: false })
    .order("symbol", { ascending: true })
    .range(i * 1000, i * 1000 + 999);
}
