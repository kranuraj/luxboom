// Admin → Performance: what scanner/perf.py writes to perf_feed.data.

export type PerfStats = {
  /** Signals measured. */
  n: number;
  /** % higher at the end; % that beat Nifty 50 over the same dates. */
  hit: number;
  beat: number;
  /** Return % (median, average), Nifty 50's average over the same dates, and all NSE stocks' average and % up. */
  median: number;
  mean: number;
  nifty: number;
  base: number | null;
  baseHit: number | null;
  /** Median best and worst move along the way (%, from the signal-day close). */
  gain: number;
  drop: number;
};

export type PerfMarket = "all" | "up" | "mixed" | "down";
export type PerfView = "since" | "horizon";

export type PerfCells = Record<PerfMarket, { since: Record<string, PerfStats | null>; horizon: Record<string, PerfStats | null> }>;

export type PerfSegment = { id: string; label: string; cells: PerfCells };

export type PerfFeed = {
  exchange: "NSE";
  updatedAt: string;
  asOf: string;
  /** First signal day measured; first day of theme history. */
  from: string | null;
  themeFrom: string | null;
  strategies: { id: "dot" | "breakout" | "themes"; label: string; segments: PerfSegment[] }[];
};

export const PERF_COHORTS = ["1W", "1M", "3M", "6M", "1Y", "2Y"];
export const PERF_HORIZONS = ["1W", "1M", "3M", "6M", "1Y"];
export const PERF_MARKETS: [PerfMarket, string][] = [
  ["all", "Any market"],
  ["up", "Uptrend"],
  ["mixed", "Mixed"],
  ["down", "Downtrend"],
];
/** Fewer signals than this and the row is marked as too few to trust. */
export const PERF_MIN_N = 30;
