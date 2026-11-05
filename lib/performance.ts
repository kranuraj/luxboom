// Admin → Performance: what scanner/perf.py writes to perf_feed.data.

export type PerfStats = {
  /** Signals measured, and the number of different weeks they came from. */
  n: number;
  weeks?: number;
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

/** One month's signals, measured 1 month later; edge = average return minus all NSE stocks' average. */
export type PerfMonth = { m: string; n: number; hit: number; beat: number; median: number; edge: number | null };

export type PerfSegment = { id: string; label: string; cells: PerfCells; monthly?: PerfMonth[] };

export type PerfFeed = {
  exchange: "NSE";
  updatedAt: string;
  asOf: string;
  /** First signal day measured; first day of theme history. */
  from: string | null;
  themeFrom: string | null;
  strategies: { id: string; label: string; segments: PerfSegment[] }[];
  /** The owner's strategy (readings since this was added). */
  setup?: SetupFeed;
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

/** Fewer different weeks than this and the row is marked as too few to trust. */
export const PERF_MIN_WEEKS = 10;

export type Verdict = "edge" | "mixed" | "none" | "few";

/** Quarters (newest first) from the monthly record: signal-weighted edge per quarter. */
export function quarters(monthly: PerfMonth[] = []): { q: string; edge: number; n: number }[] {
  const by = new Map<string, { sum: number; n: number }>();
  for (const m of monthly) {
    if (m.edge == null) continue;
    const [y, mo] = m.m.split("-").map(Number);
    const q = `${y} Q${Math.ceil(mo / 3)}`;
    const cur = by.get(q) ?? { sum: 0, n: 0 };
    by.set(q, { sum: cur.sum + m.edge * m.n, n: cur.n + m.n });
  }
  return [...by.entries()]
    .map(([q, v]) => ({ q, edge: v.sum / v.n, n: v.n }))
    .sort((a, b) => (a.q < b.q ? 1 : -1));
}

/**
 * Edge: beats Nifty 55%+ of the time, an edge of +2% or more over all stocks, 30+ signals from 10+ weeks,
 * and a positive edge in at least 2 of the last 3 quarters. No edge: doesn't beat all stocks. Else Mixed.
 */
export function verdict(s: PerfStats | null, monthly?: PerfMonth[]): Verdict {
  if (!s || s.n < PERF_MIN_N || (s.weeks ?? 0) < PERF_MIN_WEEKS || s.base == null) return "few";
  const edge = s.mean - s.base;
  if (edge <= 0) return "none";
  const recent = quarters(monthly).filter((q) => q.n >= 10).slice(0, 3);
  const steady = recent.length >= 2 && recent.filter((q) => q.edge > 0).length >= 2;
  return s.beat >= 55 && edge >= 2 && steady ? "edge" : "mixed";
}

export const VERDICT_LABEL: Record<Verdict, string> = { edge: "Edge", mixed: "Mixed", none: "No edge", few: "Too few" };

// ── The owner's strategy: Green Dot → GD Breakout → retest of the 10/20 EMA → bounce ──

export type SetupStats = {
  /** Trades (entries), different weeks, and trades still open (no close below the 20 EMA yet). */
  n: number;
  weeks: number;
  open: number;
  /** Max gain: the highest point from the entry before the first close below the 20 EMA (median, average). */
  gain: number;
  avgGain: number;
  /** % of trades whose max gain reached +10% / +20%. */
  hit10: number;
  hit20: number;
  /** Median dip below the entry before the peak, and sessions from entry to peak. */
  dip: number;
  days: number;
  /** Closed trades: median result at the close below the 20 EMA, % that were up then, median sessions held. */
  exit: number | null;
  win: number | null;
  held: number | null;
  /** Closed trades that hit the stop (the Green Dot candle's low), %; median distance from entry to the stop (%,
   *  negative); median reward-to-risk (max gain ÷ that distance). */
  stopped: number | null;
  risk: number;
  rr: number | null;
  /** Closed trades: average result at exit. */
  avgExit?: number | null;
  /** % of trades whose max gain (under the exit rule) reached +30% / +50% / +100%, and the best one. */
  hit30?: number;
  hit50?: number;
  hit100?: number;
  maxGain?: number;
  /** Runner potential: the highest point within a year of the buy, ending only at the stop (median, % reaching
   *  +20 / +50 / +100%, best). */
  potGain?: number;
  pot20?: number;
  pot50?: number;
  pot100?: number;
  potMax?: number;
};

export type SetupTags = { bg: boolean; near: boolean; before: boolean; rs: boolean; strong?: boolean };

export type SetupLive = {
  symbol: string;
  /** retest: broke out, waiting for the touch; bounce: touched, waiting for a close above the retest high; entry: bought. */
  stage: "retest" | "bounce" | "entry";
  dot: string;
  breakout: string;
  touch: string | null;
  trigger?: number | null;
  entryDay?: string;
  entry?: number;
  gain?: number;
  /** Stop: the Green Dot candle's low, and its distance from the entry (%). */
  stop?: number;
  risk?: number;
  close: number;
  tags: SetupTags;
  theme: string | null;
  /** Today's theme state is Emerging or Leading. */
  strong: boolean;
  /** RSI now (at the entry for an entry), the strategy's three checks, and whether all pass. */
  rsi?: number | null;
  checks?: { rsi: boolean; rs: boolean; market: boolean; channel?: boolean };
  /** The Green Dot's deviation-channel zone on its day. */
  zone?: string | null;
  match?: boolean;
};

/** A combination of entry facts, scored on closed trades: average result at exit overall and in each half. */
export type ComboStats = {
  n: number;
  weeks: number;
  exit: number;
  exitFirst: number;
  exitSecond: number;
  win: number;
  gain: number;
  hit10: number;
  stopped: number;
  worse: number;
};

export type SetupResearch = {
  /** The day splitting the closed trades into halves. */
  split: string;
  tested?: number;
  base: ComboStats | null;
  top: (ComboStats & { facts: string[]; label: string })[];
};

export type SetupFeed = {
  rules: { retestWithin: number; bounceWithin: number; rsNear: number; rsi?: number };
  /** Today's market state (the Themes tab banner). */
  market?: PerfMarket;
  /** The best-so-far strategy: setup + RSI 70+ + RS line near its high, market not in a downtrend, dot in the upper channel half. */
  concept?: {
    cells: Record<PerfMarket, SetupStats | null>;
    halves: { split: string; first: SetupStats | null; second: SetupStats | null };
    monthly: { m: string; n: number; gain: number; hit10: number; win: number | null; avgExit: number | null }[];
    /** Every setup, no filters, for comparison. */
    base: SetupStats | null;
    /** The strategy's biggest runners by potential. */
    winners?: { symbol: string; day: string; entry: number; gain: number; potential: number; exit: number | null; open: boolean }[];
  };
  live: SetupLive[];
};
