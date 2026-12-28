// What the chart page receives: candles plus the indicators' finished results. No indicator logic.
import type { Timeframe } from "./types";

/** MKT: Markets (Bitcoin and gold), live from Binance, never stored. */
export type Exchange = "NSE" | "BSE" | "MKT";

/** Number arrays travel with null for missing values. */
export type Num = number | null;

export interface ChartPayload {
  exchange: Exchange;
  symbol: string;
  name: string | null;
  tf: Timeframe;
  /** When the scan last stored candles (ISO), and which index LuxRS compares against. */
  updatedAt: string | null;
  benchmark: string | null;
  /** "more": older years can be loaded (scroll to the start); "all": this is the whole history. */
  history?: "more" | "all";
  candles: { time: number[]; open: number[]; high: number[]; low: number[]; close: number[]; volume: number[] };
  boom: {
    ema: [Num[], Num[], Num[], Num[]];
    /** [bar, dark] for Green and Red Dots (dark or light shade), with the marker's y position. */
    greenDots: [number, boolean, number][];
    redDots: [number, boolean, number][];
    /** [bar, Green Dot bar, marker y]. */
    breakouts: [number, number, number][];
    greenLine: { index: number; price: number } | null;
    redLine: { index: number; price: number } | null;
    golden: number[];
    /** Volume colour per candle: H/N/L (high/normal/low) + u/d, or "" before the average is ready. */
    volKey: string[];
    /** [bar, letter, up]. */
    ayq: [number, "A" | "Y" | "Q", boolean][];
    /** Momentum ▲: bars where RSI (14) first goes above 70. */
    momentum: number[];
    /** How far each EMA's cloud reaches above and below it. Optional: charts cached before it lack it. */
    cloud?: Num[];
    channel: { from: number; to: number; start: number; end: number; sd: number } | null;
  };
  /** Price action: structure breaks, order blocks, equal highs / lows, swing range, fair value gaps. */
  pac: import("./pac").Pac | null;
  cp: import("./patterns").Patterns;
  /** Anchored VWAPs from the latest GD Breakout, Green Dot, swing high and swing low. */
  avwap: import("./avwap").AvwapLine[];
  /** LuxSuper: the channel's upper and lower edges. */
  aura: { hi: Num[]; lo: Num[] };
  /** Stage analysis (weekly stages 1–4, its average and box); null on intraday charts. Optional: charts
   *  cached before it existed don't have it. */
  stage?: import("./stage").StageResult | null;
  info: { adr: Num; rsi: Num; fromHigh52: Num; high52: Num; ema10Dist: Num };
  rs: {
    rs: Num[];
    fast: Num[];
    slow: Num[];
    trend: Num[];
    bullCross: number[];
    bearCross: number[];
    newHigh: number[];
    beforePrice: number[];
    table: { ts: Num; ms: Num; market: Num; stock: Num; newHigh: boolean; beforePrice: boolean };
  } | null;
  /** DVRS: the plain RS line with its average, scaled so its latest value is the stock's RS Rating
   *  (1–99) when that is known. Optional: charts loaded before it existed don't have it. */
  dvrs?: { rs: Num[]; avg: Num[]; up: number[]; down: number[]; /** Background per bar: g(reen) r(ed) n(one) -. */ bg?: string; /** Trend and Momentum Scores of the line itself. */ ts?: Num; ms?: Num; newHigh: number[]; beforePrice: number[]; rating: Num; /** RS Ratings over 1, 3, 6, 9 and 12 months, once the scan has stored them. */ ratings?: Num[] | null } | null;
  rsi: { rsi: Num[]; ma: Num[] };
  /** TTM Squeeze at its default inputs (lib/chart/squeeze.ts): histogram, column and dot colour codes. */
  sqz: { mom: Num[]; col: string; dot: string };
  vol: {
    sma: Num[];
    /** Column colour per bar: u(p) d(own) l(ow) p(ocket) y (dry) w (lowest). */
    color: string;
    high: [number, string][];
    low: [number, string][];
    stats: { turnoverCr: Num; turnoverChange: Num; rvol: Num; dry: boolean; udRatio: Num };
  };
}
