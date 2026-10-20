import "server-only";
import { DEFAULT_LOOKBACK_DAYS, isDemo } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";

export async function getLookbackDays(): Promise<number> {
  if (isDemo) return DEFAULT_LOOKBACK_DAYS;
  const supabase = await createClient();
  const { data } = await supabase.from("settings").select("value").eq("key", "lookback_days").maybeSingle();
  const days = Number(data?.value);
  return Number.isFinite(days) && days > 0 ? days : DEFAULT_LOOKBACK_DAYS;
}
