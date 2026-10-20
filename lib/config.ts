// With no Supabase keys the app runs in demo mode: sample data, no login.
export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const isDemo = !supabaseUrl || !supabaseAnonKey;

export const DEFAULT_LOOKBACK_DAYS = 90;

export const ALL_EXCHANGES = ["NSE", "BSE"] as const;

/** The exchanges the admin has switched on (settings key "exchanges"); both when unset or invalid. */
export function parseExchanges(value: unknown): ("NSE" | "BSE")[] {
  const list = Array.isArray(value) ? ALL_EXCHANGES.filter((ex) => value.includes(ex)) : [];
  return list.length ? list : [...ALL_EXCHANGES];
}
