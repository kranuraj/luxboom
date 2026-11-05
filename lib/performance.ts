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
