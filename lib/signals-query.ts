import type { SupabaseClient } from "@supabase/supabase-js";
import { parseOrder } from "@/lib/ema";
import type { Exchange, FeedMeta, SignalRow } from "@/lib/types";

// Supabase returns at most 1,000 rows per request, so larger lists are read in parallel pages.
const PAGE = 1000;
const BASE_COLUMNS = "symbol, name, signal_type, signal_date, green_dot_date, dot_shade, ema_order, close, rvol";

type SignalRecord = {
  symbol: string;
  name: string | null;
  signal_type: "green_dot" | "breakout";
  signal_date: string;
  green_dot_date: string | null;
  dot_shade: "dark" | "light" | null;
  ema_order: string | null;
  close: number | null;
  rvol: number | null;
  listed_on?: string | null;
  dot_close?: number | null;
  adr_pct?: number | null;
  rsi?: number | null;
  channel_dev?: number | null;
  from_high52?: number | null;
};

function toRow(exchange: Exchange, r: SignalRecord): SignalRow {
  const type = r.signal_type === "breakout" ? "breakout" : "dot";
  return {
    id: `${exchange}-${r.symbol}-${type}-${r.signal_date}`,
    exchange,
    symbol: r.symbol,
    name: r.name ?? r.symbol,
    type,
    date: r.signal_date,
    dotDate: r.green_dot_date,
    shade: r.dot_shade === "dark" ? "dark" : "light",
    emaOrder: parseOrder(r.ema_order),
    close: Number(r.close ?? 0),
    rvol: Number(r.rvol ?? 0),
    listedOn: r.listed_on ?? null,
    dotClose: r.dot_close == null ? null : Number(r.dot_close),
    adrPct: r.adr_pct == null ? null : Number(r.adr_pct),
    rsi: r.rsi == null ? null : Number(r.rsi),
    channelDev: r.channel_dev == null ? null : Number(r.channel_dev),
    fromHigh52: r.from_high52 == null ? null : Number(r.from_high52),
  };
}

async function readPages(supabase: SupabaseClient, exchange: Exchange, since: string, columns: string, table: string) {
  const base = () =>
    supabase.from(table).select(columns).eq("exchange", exchange).gte("signal_date", since);

  const { count, error } = await supabase
    .from(table)
    .select("symbol", { count: "exact", head: true })
    .eq("exchange", exchange)
    .gte("signal_date", since);
  if (error) return { data: null, error };

  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  const results = await Promise.all(
    Array.from({ length: pages }, (_, i) =>
      base()
        .order("signal_date", { ascending: false })
        .order("symbol", { ascending: true })
        .order("signal_type", { ascending: true })
        .range(i * PAGE, i * PAGE + PAGE - 1),
    ),
  );
  const failed = results.find((r) => r.error);
  if (failed) return { data: null, error: failed.error };
  return { data: results.flatMap((r) => (r.data ?? []) as unknown as SignalRecord[]), error: null };
}

/** All signals for one exchange since a date, plus its last update time. Works with the server or browser client.
 *  `table`: "signals" (daily candles) or "signals_weekly". */
export async function fetchExchange(
  supabase: SupabaseClient,
  exchange: Exchange,
  since: string,
  table = "signals",
): Promise<{ rows: SignalRow[]; meta: FeedMeta | null }> {
  const metaQuery = supabase.from("feed_meta").select("updated_at, status").eq("exchange", exchange).maybeSingle();

  // Older databases may not have the newer columns yet; fall back step by step.
  let result = await readPages(supabase, exchange, since, `${BASE_COLUMNS}, listed_on, dot_close, adr_pct, rsi, channel_dev, from_high52`, table);
  if (result.error) result = await readPages(supabase, exchange, since, `${BASE_COLUMNS}, listed_on, dot_close, adr_pct, rsi, channel_dev`, table);
  if (result.error) result = await readPages(supabase, exchange, since, `${BASE_COLUMNS}, listed_on, dot_close, adr_pct, rsi`, table);
  if (result.error) result = await readPages(supabase, exchange, since, `${BASE_COLUMNS}, listed_on`, table);
  if (result.error) result = await readPages(supabase, exchange, since, BASE_COLUMNS, table);
  // Still failing (offline, or the read was refused): say so, rather than showing an empty list.
  if (result.error) throw result.error;

  const { data: meta } = await metaQuery;
  return {
    rows: (result.data ?? []).map((r) => toRow(exchange, r)),
    meta: meta ? { updatedAt: meta.updated_at as string, status: meta.status === "confirmed" ? "confirmed" : "provisional" } : null,
  };
}
