// The RS tab (LuxRS): what the scanner writes to rs_daily (scanner/rs.py) and the site reads.
import type { Exchange } from "@/lib/types";

/** One stock on one session. */
export type RsRow = {
  exchange: Exchange;
  symbol: string;
  name: string;
  /** YYYY-MM-DD (IST trading day). */
  day: string;
  /** Trend Score (smoothed), −100 to +100, and Momentum Score, (RSI − 50) × 2. */
  ts: number | null;
  ms: number | null;
  /** RS line at a new 52-week high; and doing so while price isn't at a new 52-week high. */
  rsNh: boolean;
  rsBefore: boolean;
  /** Bullish background (Trend Score above 20), and the day it started. */
  bg: boolean;
  bgStarted: boolean;
  /** Trend Score crossed above 0 / above 60 that day (upward crosses only). */
  trendUp: boolean;
  strongBull: boolean;
  /** DVRS only: its line crossed above its average that day. */
  lineUp?: boolean;
  close: number | null;
  /** Stock and benchmark % change that day. */
  dayChange: number | null;
  marketChange: number | null;
  fromHigh52: number | null;
  rvol: number | null;
  /** ADR % from daily candles (null before supabase/adr-columns.sql). */
  adrPct: number | null;
  /** RS Rating 1–99 (O'Neil style) against the RS benchmark (null before supabase/rs-rating.sql). */
  rsRating?: number | null;
  /** RS Ratings over 1, 3, 6 and 9 months, then the rating itself (daily readings only). */
  rsRatings?: (number | null)[] | null;
  /** Share of the last 21 sessions the stock did better than the benchmark, 0–100 (null before supabase/rs-days.sql). */
  rsDays?: number | null;
  /** Passes Minervini's Trend Template (all 8 rules). */
  tt?: boolean;
  rsi: number | null;
  /** 70+: RSI (14) first closed above 70 on the row's day (the chart's Momentum mark). */
  rsi70: boolean;
  /** EMAs by value, highest first. */
  emaOrder: number[];
  /** Latest close. */
  ltp: number | null;
};

export type RsMeta = {
  updatedAt: string;
  status: "provisional" | "confirmed";
  benchmark: string | null;
  benchmarkName: string | null;
  asOf: string | null;
};

/** Trend Score / Momentum Score filters, as in the indicator's Pine Screener inputs. */
export type ScoreFilter = { mode: "any" } | { mode: "min"; min: number } | { mode: "between"; min: number; max: number };

export const TS_OPTIONS: [string, ScoreFilter][] = [
  ["Any", { mode: "any" }],
  ["10 and above", { mode: "min", min: 10 }],
  ["20 and above", { mode: "min", min: 20 }],
  ["30 and above", { mode: "min", min: 30 }],
  ["10 to 20", { mode: "between", min: 10, max: 20 }],
  ["10 to 30", { mode: "between", min: 10, max: 30 }],
  ["20 to 30", { mode: "between", min: 20, max: 30 }],
];

export const MS_OPTIONS: [string, ScoreFilter][] = [
  ["Any", { mode: "any" }],
  ["0 and above", { mode: "min", min: 0 }],
  ["20 and above", { mode: "min", min: 20 }],
  ["40 and above", { mode: "min", min: 40 }],
  ["60 and above", { mode: "min", min: 60 }],
  ["80 and above", { mode: "min", min: 80 }],
  ["0 to 20", { mode: "between", min: 0, max: 20 }],
  ["20 to 40", { mode: "between", min: 20, max: 40 }],
  ["40 to 60", { mode: "between", min: 40, max: 60 }],
  ["60 to 80", { mode: "between", min: 60, max: 80 }],
];

/** The yes/no conditions, each a checkbox. */
export type RsFlag = "rsNh" | "rsBefore" | "bgStarted" | "bg" | "trendUp" | "strongBull" | "lineUp";

/** Whose line the RS tab reads: LuxRS (adjusted for the 52-week high) or DVRS (the plain line and its average). */
export type RsLine = "luxrs" | "dvrs";

/** [flag, chip label, full name (tooltip and screen readers)] */
export const RS_FLAGS: [RsFlag, string, string][] = [
  ["rsNh", "RS line new high", "RS line new high: the RS line made a new 52-week high"],
  ["rsBefore", "RS > P", "RS new high before price: the RS line made a new 52-week high while price did not"],
  ["bgStarted", "BG ↑", "Bullish background started: the Trend Score crossed above 20"],
  ["bg", "BG", "Bullish background: the Trend Score is above 20"],
  ["trendUp", "TS ↑0", "Trend turned up: the Trend Score crossed above 0"],
  ["strongBull", "TS ↑60", "Strong bullish: the Trend Score crossed above 60"],
];

/** The same conditions read off the DVRS line. The first two come first: who has just turned. */
export const DVRS_FLAGS: [RsFlag, string, string][] = [
  ["bgStarted", "Just green", "Just turned green: the first day the line is above a rising average"],
  ["bg", "Green", "In the green zone: the line is above its average and the average is rising"],
  ["lineUp", "Avg ↑", "Crossed above its average: the line turned from red to green that day"],
  ["rsNh", "RS NH", "RS line new high: the DVRS line made a new 52-week high"],
  ["rsBefore", "RS > P", "RS new high before price: the DVRS line made a new 52-week high while price did not"],
  ["trendUp", "TS ↑0", "Trend turned up: the Trend Score crossed above 0"],
  ["strongBull", "TS ↑60", "Strong bullish: the Trend Score crossed above 60"],
];
export const flagsOf = (line: RsLine | undefined) => (line === "dvrs" ? DVRS_FLAGS : RS_FLAGS);

/** Database column for each flag of LuxRS, and of DVRS. */
export const DVRS_COLUMN: Record<RsFlag, string> = {
  rsNh: "dv_nh",
  rsBefore: "dv_before",
  bgStarted: "dv_started",
  bg: "dv_green",
  trendUp: "dv_trend_up",
  strongBull: "dv_strong",
  lineUp: "dv_line_up",
};
export const FLAG_COLUMN: Record<Exclude<RsFlag, "lineUp">, string> = {
  rsNh: "rs_nh",
  rsBefore: "rs_before",
  bgStarted: "bg_started",
  bg: "bg",
  trendUp: "trend_up",
  strongBull: "strong_bull",
};

/** RS Rating periods and RS days, each with "at least" choices. `at`: its place in rsRatings. */
export type RatingKey = "m1" | "m3" | "m6" | "m9" | "m12" | "days";
export const RS_RATINGS: { key: RatingKey; label: string; name: string; steps: number[]; at?: number }[] = [
  { key: "m1", label: "1M", name: "RS Rating, 1 month", steps: [70, 80, 90], at: 0 },
  { key: "m3", label: "3M", name: "RS Rating, 3 months", steps: [70, 80, 90], at: 1 },
  { key: "m6", label: "6M", name: "RS Rating, 6 months", steps: [70, 80, 90], at: 2 },
  { key: "m9", label: "9M", name: "RS Rating, 9 months", steps: [70, 80, 90], at: 3 },
  { key: "m12", label: "12M", name: "RS Rating, 12 months", steps: [70, 80, 90] },
  { key: "days", label: "Days", name: "RS days: share of the last 21 sessions ahead of the index", steps: [50, 60, 70] },
];
export type RatingFilter = Partial<Record<RatingKey, number>>;

/** The rating filter as it's stored and cached: known periods and steps only, in a fixed order; none = undefined. */
export function cleanRatings(f: unknown): RatingFilter | undefined {
  if (!f || typeof f !== "object") return undefined;
  const v = f as Record<string, unknown>;
  const on = RS_RATINGS.filter((r) => r.steps.includes(v[r.key] as number)).map((r) => [r.key, v[r.key]]);
  return on.length ? (Object.fromEntries(on) as RatingFilter) : undefined;
}

export function ratingOf(r: RsRow, key: RatingKey): number | null {
  if (key === "days") return r.rsDays ?? null;
  if (key === "m12") return r.rsRating ?? null;
  return r.rsRatings?.[RS_RATINGS.find((x) => x.key === key)!.at!] ?? null;
}

export type RsFilters = {
  ts: ScoreFilter;
  ms: ScoreFilter;
  flags: RsFlag[];
  /** Lowest RS Rating per period, and RS days. Daily readings only. */
  ratings?: RatingFilter;
  /** Read off the DVRS line instead of LuxRS. */
  line?: "dvrs";
};

/** Default view: RS line new high. */
export const DEFAULT_RS_FILTERS: RsFilters = { ts: { mode: "any" }, ms: { mode: "any" }, flags: ["rsNh"] };
/** DVRS opens on the stocks that have just turned green. */
export const DEFAULT_DVRS_FILTERS: RsFilters = { ts: { mode: "any" }, ms: { mode: "any" }, flags: ["bgStarted"], line: "dvrs" };

/** Benchmarks offered in Admin; any Yahoo Finance index symbol can also be typed in. */
export const RS_BENCHMARKS: { symbol: string; name: string }[] = [
  { symbol: "^CRSLDX", name: "Nifty 500" },
  { symbol: "^NSEI", name: "Nifty 50" },
  { symbol: "^CNX100", name: "Nifty 100" },
  { symbol: "^CNX200", name: "Nifty 200" },
];
export const DEFAULT_RS_BENCHMARK = RS_BENCHMARKS[0];

/** Indexes a member can compare LuxRS against on the chart (the scan stores their prices; keep in step
 *  with CHART_INDEXES in scanner/scan.py). Nifty 500 is the default. */
export const CHART_RS_BENCHMARKS: { symbol: string; name: string }[] = [
  ...RS_BENCHMARKS,
  { symbol: "^NSMIDCP", name: "Nifty Next 50" },
  { symbol: "NIFTY_MIDCAP_100.NS", name: "Nifty Midcap 100" },
  { symbol: "^NSEBANK", name: "Nifty Bank" },
  { symbol: "^BSESN", name: "Sensex" },
];

/** Trend symbols from the indicator's table. */
export function trendSymbol(ts: number | null) {
  if (ts == null) return "";
  return ts > 30 ? "▲▲" : ts > 10 ? "▲" : ts < -30 ? "▼▼" : ts < -10 ? "▼" : "●";
}
