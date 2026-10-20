import "server-only";
import { DEFAULT_LOOKBACK_DAYS, isDemo } from "@/lib/config";
import { addDays, todayIST } from "@/lib/dates";
import { parseOrder } from "@/lib/ema";
import { sampleMeta, sampleRows } from "@/lib/sample";
import { createClient } from "@/lib/supabase/server";
import type { Exchange, FeedMeta, ScreenerData, SignalRow } from "@/lib/types";

type SignalRecord = {
  exchange: Exchange;
  symbol: string;
  name: string | null;
  signal_type: "green_dot" | "breakout";
  signal_date: string;
  green_dot_date: string | null;
  dot_shade: "dark" | "light" | null;
  ema_order: string | null;
  close: number | null;
  rvol: number | null;
};

export async function getLookbackDays(): Promise<number> {
  if (isDemo) return DEFAULT_LOOKBACK_DAYS;
  const supabase = await createClient();
  const { data } = await supabase.from("settings").select("value").eq("key", "lookback_days").maybeSingle();
  const days = Number(data?.value);
  return Number.isFinite(days) && days > 0 ? days : DEFAULT_LOOKBACK_DAYS;
}

export async function getScreenerData(exchange: Exchange): Promise<ScreenerData> {
  if (isDemo) {
    return {
      exchange,
      rows: sampleRows(exchange, DEFAULT_LOOKBACK_DAYS),
      meta: sampleMeta(),
      lookbackDays: DEFAULT_LOOKBACK_DAYS,
      demo: true,
      isAdmin: true,
    };
  }

  const supabase = await createClient();
  const lookbackDays = await getLookbackDays();
  const since = addDays(todayIST(), -lookbackDays);

  const [{ data: signals }, { data: meta }, { data: auth }] = await Promise.all([
    supabase
      .from("signals")
      .select("exchange, symbol, name, signal_type, signal_date, green_dot_date, dot_shade, ema_order, close, rvol")
      .eq("exchange", exchange)
      .gte("signal_date", since)
      .order("signal_date", { ascending: false })
      .order("symbol", { ascending: true })
      .limit(5000),
    supabase.from("feed_meta").select("updated_at, status").eq("exchange", exchange).maybeSingle(),
    supabase.auth.getUser(),
  ]);

  let isAdmin = false;
  if (auth.user) {
    const { data: profile } = await supabase.from("profiles").select("is_admin").eq("id", auth.user.id).maybeSingle();
    isAdmin = Boolean(profile?.is_admin);
  }

  const rows: SignalRow[] = ((signals ?? []) as SignalRecord[]).map((r) => {
    const type = r.signal_type === "breakout" ? "breakout" : "dot";
    return {
      id: `${r.exchange}-${r.symbol}-${type}-${r.signal_date}`,
      exchange: r.exchange,
      symbol: r.symbol,
      name: r.name ?? r.symbol,
      type,
      date: r.signal_date,
      dotDate: r.green_dot_date,
      shade: r.dot_shade === "dark" ? "dark" : "light",
      emaOrder: parseOrder(r.ema_order),
      close: Number(r.close ?? 0),
      rvol: Number(r.rvol ?? 0),
    };
  });

  const feedMeta: FeedMeta | null = meta
    ? { updatedAt: meta.updated_at as string, status: meta.status === "confirmed" ? "confirmed" : "provisional" }
    : null;

  return { exchange, rows, meta: feedMeta, lookbackDays, demo: false, isAdmin };
}
