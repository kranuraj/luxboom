/** Candle timeframe for signals and RS: daily (default) or weekly. */
export type Timeframe = "D" | "W";

export type Exchange = "NSE" | "BSE";
export type SignalType = "dot" | "breakout";

export type SignalRow = {
  id: string;
  exchange: Exchange;
  symbol: string;
  name: string;
  type: SignalType;
  /** Signal date, YYYY-MM-DD (IST trading day). For a breakout, the breakout day. */
  date: string;
  /** For a breakout, the GD day it broke out from. */
  dotDate: string | null;
  shade: "dark" | "light";
  /** The four EMAs ordered by value, highest first, e.g. [10, 20, 50, 200]. */
  emaOrder: number[];
  close: number;
  /** Volume as a multiple of its average. */
  rvol: number;
  /** Listing date when the stock listed within the last two years (recent IPOs), else null. */
  listedOn: string | null;
  /** Close on the GD day; Δ is the move from there to the latest close. */
  dotClose: number | null;
  /** ADR %, the indicator's average daily range (last 14 completed days). */
  adrPct: number | null;
  /** RSI 14 on the latest day. */
  rsi: number | null;
  /** 70+: RSI (14) first closed above 70 on the latest day (the chart's Momentum mark). */
  rsi70: boolean;
  /** The signal day's close in the indicator's deviation channel, in deviations from its middle line. */
  channelDev: number | null;
  /** Latest close against the 52-week high, in % (−10 = 10% below it). */
  fromHigh52: number | null;
};

export type FeedMeta = {
  updatedAt: string;
  status: "confirmed" | "provisional";
};

export type ScreenerData = {
  exchange: Exchange;
  rows: SignalRow[];
  meta: FeedMeta | null;
  lookbackDays: number;
  demo: boolean;
  isAdmin: boolean;
};

export type Viewer = {
  id: string;
  name: string | null;
  email: string | null;
};

/** A row of the admin's People list (profiles table). */
export type Person = {
  id: string;
  email: string;
  username: string | null;
  /** Last day of access (India time), or null for no expiry. */
  expires_at: string | null;
  full_name: string | null;
  tradingview_username: string | null;
  status: "pending" | "approved" | "removed";
  is_admin: boolean;
  created_at: string;
  /** Terms of use version last agreed to (null if never). */
  terms_version?: number | null;
};
