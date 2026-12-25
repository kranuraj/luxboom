// The Themes tab: what the scanner writes to theme_feed.data (scanner/themes.py) and the site reads.
// Returns are in %, equal-weighted across a theme's stocks; "rs" is the theme's return minus Nifty 50's.

export type ThemePeriod = "d" | "t" | "w" | "m" | "q";

/** Today, 3 days (3 sessions), 1 week (5), 1 month (21) and 3 months (63). */
export const THEME_PERIODS: [ThemePeriod, string][] = [
  ["d", "Today"],
  ["t", "3D"],
  ["w", "1W"],
  ["m", "1M"],
  ["q", "3M"],
];

export type PeriodValues = Partial<Record<ThemePeriod, number | null>>;

/** Rotation: ahead of / behind Nifty over 1 month, and strength rising / falling over the last week. */
export type ThemeState = "emerging" | "leading" | "fading" | "lagging";

export type ThemeStock = {
  symbol: string;
  name: string;
  close: number | null;
  ret: PeriodValues;
  /** Above its 20 / 50-day EMA. */
  above20: boolean;
  above50: boolean;
  /** EMAs by value, highest first, e.g. "10,20,50,200" (as in the screener). */
  emaOrder: string | null;
  rsi: number | null;
  /** Latest GD / GD Breakout date within the last 10 sessions, else null. */
  dot: string | null;
  breakout: string | null;
  /** Made a new 52-week high in the last 5 sessions. */
  newHigh: boolean;
  /** Last 5 sessions' average volume ÷ the 50-session average. */
  volRatio: number | null;
  /** ADR % and latest volume ÷ the previous 21 sessions' average (readings since the fit was added). */
  adr?: number | null;
  rvol?: number | null;
  /** The LuxBoom checklist: stacked EMAs, RSI ≥ 55, ADR > 4%, volume ≥ 2×; and how many pass (0–4). */
  checks?: FitChecks;
  fit?: number;
  /** RS line (close ÷ Nifty 50) at a 52-week high in the last 5 sessions / within 5% of it. */
  rsHigh?: boolean;
  rsNear?: boolean;
  /** Price range contracting: the last 10 sessions' range is 8% or less and well under the 20 before. */
  tight?: boolean;
};

/** One session on the theme timeline: x = 1-month return vs Nifty (%), y = change in strength over the
 *  week before, v = strength that day, s = state that day (v and s in readings since the timeline). */
export type TrailPoint = { d: string; x: number; y: number; v?: number; s?: ThemeState };

export type FitChecks = { ema: boolean; rsi: boolean; adr: boolean; vol: boolean };

/** GDs and GD Breakouts on one session across a theme's stocks. */
export type SignalDay = { d: string; dots: number; breakouts: number };

/** A cluster of signals: 3+ GDs or 2+ GD Breakouts within 5 sessions. */
export type Ignition = { on: boolean; since: string | null; dots: number; breakouts: number };

export type Theme = {
  id: number;
  name: string;
  /** Stocks with data / symbols in the basket. */
  count: number;
  size: number;
  /** Symbols in the basket that NSE doesn't list or that had no data. */
  missing: string[];
  ret: PeriodValues;
  rs: PeriodValues;
  /** % of stocks above their 20 / 50-day EMA, with EMAs fully stacked, at a new 52-week high in 5 sessions. */
  breadth20: number;
  breadth50: number;
  stacked: number;
  newHighs: number;
  /** Median volume ratio of the theme's stocks. */
  volRatio: number | null;
  /** Stocks with a GD / GD Breakout in the last 10 sessions. */
  dots: number;
  breakouts: number;
  /** Theme strength 0–100 (relative to the other themes), now and 1 week / 1 month ago. */
  score: number;
  scoreW: number | null;
  scoreM: number | null;
  /** Rank by score (1 = strongest), now and 1 week / 1 month ago. */
  rank: number;
  rankW: number | null;
  rankM: number | null;
  state: ThemeState;
  /** Stocks passing at least FIT_MIN of the four checks. */
  fit?: number;
  /** The last 20 sessions of signals, oldest first. */
  timeline?: SignalDay[];
  ignition?: Ignition;
  /** Theme timeline: one point per session for the last 20 sessions, oldest first (weekly in older readings).
   *  The last point is the current state. */
  trail?: TrailPoint[];
  /** Sessions in the current state (from the timeline). */
  stateDays?: number;
  /** Rank one point a week for 12 weeks, oldest first (null where not ranked). */
  rankHistory?: (number | null)[];
  /** Leader: top 5 on each of the last 3 weekly points. Thrust: share above the 20 EMA went from
   *  under 30% to 60%+ within 10 sessions. Highs up: more stocks at new 52-week highs than a week ago.
   *  Jumper: up 8+ places in 4 weeks from the bottom half. Accum: share above the 20 EMA up 20+ points
   *  in 2 weeks while the theme still trails Nifty over the month. */
  badges?: { leader: boolean; thrust: boolean; highsUp: boolean; jumper?: boolean; accum?: boolean };
  stocks: ThemeStock[];
};

export type ThemeFeed = {
  exchange: "NSE";
  /** When the scan ran (ISO) and the latest trading day in the data (YYYY-MM-DD). */
  updatedAt: string;
  asOf: string;
  status: "confirmed" | "provisional";
  nifty: { ret: PeriodValues };
  /** Market weather: Nifty 50 against its 50/200-day EMAs, and % of NSE stocks above theirs. */
  market?: {
    niftyAbove50: boolean;
    niftyAbove200: boolean;
    above50: number | null;
    above200: number | null;
    stocks: number;
    /** Market mood 0–100 from the scanner: momentum, breadth, price strength, volatility, gold. */
    mood?: MarketMood | null;
    /** Market health (missing before the first scan that counts it). */
    health?: MarketHealth | null;
  };
  themes: Theme[];
};

export const STATE_LABEL: Record<ThemeState, string> = {
  emerging: "Emerging",
  leading: "Leading",
  fading: "Fading",
  lagging: "Lagging",
};

export const STATE_HINT: Record<ThemeState, string> = {
  emerging: "Behind Nifty over the month, but gaining strength this week",
  leading: "Ahead of Nifty over the month and still gaining strength",
  fading: "Ahead of Nifty over the month, but losing strength this week",
  lagging: "Behind Nifty over the month and not gaining strength",
};

/** The LuxBoom checklist applied to theme stocks (keep in step with scanner/themes.py). */
export const FIT_MIN = 3;
export const FIT_CHECKS: [keyof FitChecks, string, string][] = [
  ["ema", "EMA", "EMAs stacked 10 › 20 › 50 › 200"],
  ["rsi", "RSI", "RSI 55 or higher"],
  ["adr", "ADR", "ADR above 4%"],
  ["vol", "Vol", "Volume 2× its 21-day average or more"],
];

/** scanner/health.py: counts per session, oldest first, the stages per week, and five yes / no checks. */
export type MarketHealth = {
  days: string[];
  hi: number[];
  lo: number[];
  up: number[];
  dn: number[];
  up4: number[];
  dn4: number[];
  /** % of stocks above their 50-day EMA. */
  a50: (number | null)[];
  /** Each week's Friday, and its stocks in stages 1 to 4. */
  weeks: string[];
  stages: number[][];
  checks: { highs: boolean; moves: boolean; big: boolean; above50: boolean; stages?: boolean };
  good: number;
  verdict: "Healthy" | "Mixed" | "Weak";
};

export type MoodFactor = { score: number; detail: string };
export type MarketMood = {
  score: number;
  zone: string;
  factors: Partial<Record<"momentum" | "breadth" | "strength" | "volatility" | "gold", MoodFactor>>;
};

export const MOOD_FACTORS: [keyof MarketMood["factors"], string][] = [
  ["momentum", "Momentum"],
  ["breadth", "Breadth"],
  ["strength", "Price strength"],
  ["volatility", "Volatility"],
  ["gold", "Gold demand"],
];

export type Setup = { stock: ThemeStock; theme: Theme };

/**
 * Setups in strong themes: stocks with a fresh GD and no GD Breakout yet, inside Emerging or
 * Leading themes; strongest theme first, then the stocks that pass most LuxBoom checks.
 */
export function setupsOf(themes: Theme[]): Setup[] {
  const seen = new Set<string>();
  const out: Setup[] = [];
  for (const theme of [...themes].sort((a, b) => b.score - a.score)) {
    if (theme.state !== "leading" && theme.state !== "emerging") continue;
    for (const stock of [...theme.stocks].sort((a, b) => (b.fit ?? 0) - (a.fit ?? 0))) {
      if (!stock.dot || stock.breakout || seen.has(stock.symbol)) continue;
      seen.add(stock.symbol);
      out.push({ stock, theme });
    }
  }
  return out;
}
