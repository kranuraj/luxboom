import type { SupabaseClient } from "@supabase/supabase-js";
import { parseOrder } from "@/lib/ema";
import { cacheGet, cacheSet } from "@/lib/local-cache";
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
  rsi70?: boolean | null;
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
    rsi70: Boolean(r.rsi70),
    channelDev: r.channel_dev == null ? null : Number(r.channel_dev),
    fromHigh52: r.from_high52 == null ? null : Number(r.from_high52),
  };
}

/** Newest first. The first page comes with the total count in one trip and is handed to `onFirst` at once,
 *  so the newest signals can show while the remaining pages load in parallel. */
async function readPages(
  supabase: SupabaseClient,
  exchange: Exchange,
  since: string,
  columns: string,
  table: string,
  onFirst?: (rows: SignalRecord[]) => void,
  /** How many pages the list had last time: those are asked for together. */
  expect = 1,
) {
  const page = (i: number, count = false) =>
    supabase
      .from(table)
      .select(columns, count ? { count: "exact" } : undefined)
      .eq("exchange", exchange)
      .gte("signal_date", since)
      .order("signal_date", { ascending: false })
      .order("symbol", { ascending: true })
      .order("signal_type", { ascending: true })
      .range(i * PAGE, i * PAGE + PAGE - 1);

  // (.then sends it now; a query otherwise waits to be awaited.)
  const ahead = Array.from({ length: Math.min(expect, 10) - 1 }, (_, i) => page(i + 1).then((r) => r));
  const first = await page(0, true);
  if (first.error) return { data: null, error: first.error };
  const firstRows = (first.data ?? []) as unknown as SignalRecord[];
  const pages = Math.max(1, Math.ceil((first.count ?? firstRows.length) / PAGE));
  if (pages > 1) onFirst?.(firstRows);

  const rest = await Promise.all(Array.from({ length: pages - 1 }, (_, i) => ahead[i] ?? page(i + 1)));
  const failed = rest.find((r) => r.error);
  if (failed) return { data: null, error: failed.error };
  return { data: [...firstRows, ...rest.flatMap((r) => (r.data ?? []) as unknown as SignalRecord[])], error: null };
}

/** All signals for one exchange since a date, plus its last update time. Works with the server or browser client.
 *  `table`: "signals" (daily candles) or "signals_weekly". */
export async function fetchExchange(
  supabase: SupabaseClient,
  exchange: Exchange,
  since: string,
  table = "signals",
  /** Called with the newest page of signals while the rest load. */
  onFirst?: (rows: SignalRow[]) => void,
): Promise<{ rows: SignalRow[]; meta: FeedMeta | null }> {
  // Sent once (a query re-sends itself each time it's awaited), shared by the two uses below.
  const metaQuery = supabase.from("feed_meta").select("updated_at, status").eq("exchange", exchange).maybeSingle().then((r) => r);

  // In the browser: if no scan has run since this list was last downloaded, use the stored copy
  // (one tiny request instead of the whole list). Same rows, same order.
  const browser = typeof window !== "undefined";
  let cacheKey: string | null = null;
  let expect = 1;
  // No stored copy: the list is asked for at the same time as its update time, not after it.
  let together = false;
  if (browser) {
    const { data: auth } = await supabase.auth.getSession();
    const user = auth.session?.user.id;
    if (user) {
      cacheKey = `signals:${user}:${table}:${exchange}`;
      const hit = await cacheGet<{ updatedAt: string; since: string; rows: SignalRow[] }>(cacheKey);
      together = !hit;
      const meta = hit ? (await metaQuery).data : null;
      if (hit) expect = Math.max(1, Math.ceil(hit.rows.length / PAGE));
      if (hit && meta?.updated_at && hit.updatedAt === meta.updated_at && hit.since <= since) {
        return {
          rows: hit.rows.filter((r) => r.date >= since),
          meta: { updatedAt: meta.updated_at as string, status: meta.status === "confirmed" ? "confirmed" : "provisional" },
        };
      }
    }
  }

  // Older databases may not have the newer columns yet; fall back step by step.
  const early = onFirst ? (rows: SignalRecord[]) => onFirst(rows.map((r) => toRow(exchange, r))) : undefined;
  let result = await readPages(supabase, exchange, since, `${BASE_COLUMNS}, listed_on, dot_close, adr_pct, rsi, channel_dev, from_high52, rsi70`, table, early, expect);
  if (result.error) result = await readPages(supabase, exchange, since, `${BASE_COLUMNS}, listed_on, dot_close, adr_pct, rsi, channel_dev, from_high52`, table, early);
  if (result.error) result = await readPages(supabase, exchange, since, `${BASE_COLUMNS}, listed_on, dot_close, adr_pct, rsi, channel_dev`, table);
  if (result.error) result = await readPages(supabase, exchange, since, `${BASE_COLUMNS}, listed_on, dot_close, adr_pct, rsi`, table);
  if (result.error) result = await readPages(supabase, exchange, since, `${BASE_COLUMNS}, listed_on`, table);
  if (result.error) result = await readPages(supabase, exchange, since, BASE_COLUMNS, table);
  // Still failing (offline, or the read was refused): say so, rather than showing an empty list.
  if (result.error) throw result.error;

  const { data: meta } = await metaQuery;
  const rows = (result.data ?? []).map((r) => toRow(exchange, r));
  // Asked for together, a scan finishing in between could label the older list with the newer time: then
  // it isn't stored, and the next visit reads it again.
  const justScanned = together && Date.now() - Date.parse(meta?.updated_at ?? "") < 2 * 60_000;
  if (cacheKey && meta?.updated_at && !justScanned) void cacheSet(cacheKey, { updatedAt: meta.updated_at, since, rows });
  return {
    rows,
    meta: meta ? { updatedAt: meta.updated_at as string, status: meta.status === "confirmed" ? "confirmed" : "provisional" } : null,
  };
}
