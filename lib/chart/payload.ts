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
    channel: { from: number; to: number; start: number; end: number; sd: number } | null;
  };
  /** Price action: structure breaks, order blocks, equal highs / lows, swing range, fair value gaps. */
  pac: import("./pac").Pac | null;
  cp: import("./patterns").Patterns;
  /** Anchored VWAPs from the latest GD Breakout, Green Dot, swing high and swing low. */
  avwap: import("./avwap").AvwapLine[];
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
  rsi: { rsi: Num[]; ma: Num[] };
  /** Better RSI: the RSI 50 line, zones per candle ("o" overbought, "u" oversold, " " neither) and
   *  whether price is above RSI 50 on each timeframe (null: no data for it, e.g. intraday for stocks). */
  brsi: { level: Num[]; zone: string; mtf: { tf: string; above: boolean | null }[] };
  vol: {
    sma: Num[];
    /** Column colour per bar: u(p) d(own) l(ow) p(ocket) y (dry) w (lowest). */
    color: string;
    high: [number, string][];
    low: [number, string][];
    stats: { turnoverCr: Num; turnoverChange: Num; rvol: Num; dry: boolean; udRatio: Num };
  };
}
