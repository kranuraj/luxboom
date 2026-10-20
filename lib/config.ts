// With no Supabase keys the app runs in demo mode: sample data, no login.
export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const isDemo = !supabaseUrl || !supabaseAnonKey;

// Members may refresh once every five minutes.
export const REFRESH_COOLDOWN_MS = 5 * 60 * 1000;
export const DEFAULT_LOOKBACK_DAYS = 90;
