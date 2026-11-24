// With no Supabase keys the app runs in demo mode: sample data, no login.
export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const isDemo = !supabaseUrl || !supabaseAnonKey;

export const DEFAULT_LOOKBACK_DAYS = 90;

export const ALL_EXCHANGES = ["NSE", "BSE"] as const;

/** Where a stock name opens: LuxChart (in-app), TradingView, or a choice when both are on. */
export const ALL_CHART_LINKS = ["lux", "tv"] as const;
export type ChartLink = (typeof ALL_CHART_LINKS)[number];
export function parseChartLinks(value: unknown): ChartLink[] {
  const list = Array.isArray(value) ? ALL_CHART_LINKS.filter((c) => value.includes(c)) : [];
  return list.length ? list : [...ALL_CHART_LINKS];
}

/** The exchanges the admin has switched on (settings key "exchanges"); both when unset or invalid. */
export function parseExchanges(value: unknown): ("NSE" | "BSE")[] {
  const list = Array.isArray(value) ? ALL_EXCHANGES.filter((ex) => value.includes(ex)) : [];
  return list.length ? list : [...ALL_EXCHANGES];
}
