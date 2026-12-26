// The day's top gainers (NSE): which stocks count, and what is shown about them.

/** One of the day's top gainers (NSE). A null is a figure that isn't known (yet). */
export type Gainer = {
  symbol: string;
  name: string;
  price: number;
  /** The day's change, %. */
  change: number;
  /** Value traded so far that day, in crore. */
  value: number | null;
  /** Volume ÷ its usual volume. */
  rvol: number | null;
  /** % from the 52-week high (0: at it, or above the old one). */
  high: number | null;
  /** At the day's upper price limit: sellers are usually gone. */
  limit: boolean;
};
/** `at`: when the prices are from (UTC); null for the scan's own closing prices. */
export type Gainers = { day: string; at: string | null; rows: Gainer[] };

export const TOP_GAINERS = 50;
/** Left out: very cheap stocks, and those too thinly traded to buy or sell easily. */
export const MIN_PRICE = 20;
export const MIN_VALUE = 2;
export const NEAR_HIGH = -5;

/** A stock from the scan, for its latest day. */
export type ScanStock = { symbol: string; name: string | null; close: number | null; change: number | null; rvol: number | null; fromHigh: number | null };
/** NSE's own prices: last, change %, high, low, then the value traded in crore (main-board stocks only). */
export type RawQuote = number[];

const BANDS = [5, 10, 20];

/** The biggest risers: NSE's 15-minute prices while they are the newest, else the scan's, with what each knows. */
export function pickGainers(scan: { day: string; at: string; stocks: ScanStock[] } | null, live: { day: string; at: string; prices: Record<string, RawQuote> } | null, bands: Record<string, number>): Gainers | null {
  if (!scan && !live) return null;
  const useLive = Boolean(live && (!scan || live.day > scan.day || (live.day === scan.day && Date.parse(live.at) > Date.parse(scan.at))));
  const day = useLive ? live!.day : scan!.day;
  const quotes = live && live.day === day ? live.prices : null;
  // Before the job has stored any values, nothing can be told apart by them.
  const valued = quotes !== null && Object.values(quotes).some((q) => q.length > 4);
  const rows: Gainer[] = [];
  for (const s of scan?.stocks ?? []) {
    const q = quotes && Object.hasOwn(quotes, s.symbol) ? quotes[s.symbol] : null;
    const price = useLive ? q?.[0] : s.close;
    const change = useLive ? q?.[1] : s.change;
    if (price == null || change == null || price < MIN_PRICE || change <= 0) continue;
    const value = q?.[4] ?? null;
    if (valued && (value ?? 0) < MIN_VALUE) continue;
    const peak = s.close != null && s.fromHigh != null ? s.close / (1 + s.fromHigh / 100) : null;
    const band = bands[s.symbol];
    rows.push({
      symbol: s.symbol,
      name: s.name ?? s.symbol,
      price,
      change,
      value,
      rvol: day === scan!.day ? s.rvol : null, // another day's volume says nothing about today
      high: peak ? Math.min(0, (price / peak - 1) * 100) : null,
      limit: BANDS.includes(band) && change >= band - 0.3 && (!q || price >= q[2]),
    });
  }
  rows.sort((a, b) => b.change - a.change || (b.value ?? 0) - (a.value ?? 0) || a.symbol.localeCompare(b.symbol));
  return { day, at: useLive ? live!.at : null, rows: rows.slice(0, TOP_GAINERS) };
}
