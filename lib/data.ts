import "server-only";
import { DEFAULT_LOOKBACK_DAYS, isDemo } from "@/lib/config";
import { addDays, todayIST } from "@/lib/dates";
import { sampleMeta, sampleRows } from "@/lib/sample";
import { fetchExchange } from "@/lib/signals-query";
import { createClient } from "@/lib/supabase/server";
import type { Exchange, ScreenerData, Viewer } from "@/lib/types";

export async function getLookbackDays(): Promise<number> {
  if (isDemo) return DEFAULT_LOOKBACK_DAYS;
  const supabase = await createClient();
  const { data } = await supabase.from("settings").select("value").eq("key", "lookback_days").maybeSingle();
  const days = Number(data?.value);
  return Number.isFinite(days) && days > 0 ? days : DEFAULT_LOOKBACK_DAYS;
}

type ProfileInfo = { is_admin: boolean; full_name?: string | null };

/** The signed-in member's admin flag and name. Works before the name column exists. */
async function readProfile(supabase: Awaited<ReturnType<typeof createClient>>, id: string | undefined): Promise<ProfileInfo | null> {
  if (!id) return null;
  const full = await supabase.from("profiles").select("is_admin, full_name").eq("id", id).maybeSingle();
  if (!full.error) return full.data as ProfileInfo | null;
  const basic = await supabase.from("profiles").select("is_admin").eq("id", id).maybeSingle();
  return basic.data as ProfileInfo | null;
}

export async function getScreenerData(exchange: Exchange): Promise<ScreenerData & { since: string; viewer: Viewer | null }> {
  if (isDemo) {
    return {
      exchange,
      rows: sampleRows(exchange, DEFAULT_LOOKBACK_DAYS),
      meta: sampleMeta(),
      lookbackDays: DEFAULT_LOOKBACK_DAYS,
      since: addDays(todayIST(), -DEFAULT_LOOKBACK_DAYS),
      demo: true,
      isAdmin: true,
      viewer: { id: "demo", name: "Demo", email: null },
    };
  }

  const supabase = await createClient();
  const [lookbackDays, { data: auth }] = await Promise.all([getLookbackDays(), supabase.auth.getUser()]);
  const since = addDays(todayIST(), -lookbackDays);

  const [{ rows, meta }, profile] = await Promise.all([fetchExchange(supabase, exchange, since), readProfile(supabase, auth.user?.id)]);

  return {
    exchange,
    rows,
    meta,
    lookbackDays,
    since,
    demo: false,
    isAdmin: Boolean(profile?.is_admin),
    viewer: auth.user ? { id: auth.user.id, name: profile?.full_name ?? null, email: auth.user.email ?? null } : null,
  };
}
