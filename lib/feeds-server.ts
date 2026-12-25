import "server-only";
import { unstable_cache } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cleanRatings, flagsOf, type RsFilters, type RsMeta, type RsRow, type ScoreFilter } from "@/lib/rs";
import { extraColumns, missingColumn, RS_LIMIT, rsPage, toRow as rsRow, type DbRow as RsDb } from "@/lib/rs-shared";
import { toRow as rtRow, type DbRow as RtDb, type RtRow } from "@/lib/retest";
import type { Exchange, Timeframe } from "@/lib/types";

// The RS and RT tabs from a shared cache: each list is read once per scan and handed to every member,
// instead of every visit asking the database. Only after the member's own read of the tab's meta row
// (members only by the database's rules; for RS also only while the RS tab is switched on). If that
// read fails, nothing comes from the cache and the browser reads the database itself, as before.

async function memberClient(): Promise<SupabaseClient> {
  const { createClient } = await import("@/lib/supabase/server");
  return (await createClient()) as unknown as SupabaseClient;
}

async function serverClient(): Promise<SupabaseClient> {
  const { createAdminClient } = await import("@/lib/supabase/admin");
  return createAdminClient() as unknown as SupabaseClient;
}

// ── Input checks (these arrive from the browser) ──

const SYMBOL = /^[A-Z0-9&._-]{1,40}$/;
export const okExchange = (e: unknown): e is Exchange => e === "NSE" || e === "BSE";
export const okTf = (t: unknown): Timeframe => (t === "W" ? "W" : "D");

function okScore(f: unknown): ScoreFilter | null {
  const v = f as { mode?: string; min?: unknown; max?: unknown } | null;
  if (!v || typeof v !== "object") return null;
  const n = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && Math.abs(x) <= 1000 ? x : null);
  if (v.mode === "any") return { mode: "any" };
  if (v.mode === "min" && n(v.min) !== null) return { mode: "min", min: n(v.min)! };
  if (v.mode === "between" && n(v.min) !== null && n(v.max) !== null) return { mode: "between", min: n(v.min)!, max: n(v.max)! };
  return null;
}

export function okFilters(f: unknown): RsFilters | null {
  const v = f as { ts?: unknown; ms?: unknown; flags?: unknown; ratings?: unknown; line?: unknown } | null;
  if (!v || typeof v !== "object" || !Array.isArray(v.flags) || (v.line !== undefined && v.line !== "dvrs")) return null;
  const known = new Set(flagsOf(v.line).map(([x]) => x));
  if (v.flags.length > known.size) return null;
  const ts = okScore(v.ts);
  const ms = okScore(v.ms);
  const flags = [...new Set(v.flags)].filter((x): x is RsFilters["flags"][number] => known.has(x as RsFilters["flags"][number])).sort();
  const ratings = cleanRatings(v.ratings);
  return ts && ms && flags.length === v.flags.length ? { ts, ms, flags, ...(ratings ? { ratings } : {}), ...(v.line ? { line: v.line } : {}) } : null;
}

export function okFno(f: unknown): string[] | null | undefined {
  if (f === null) return null;
  if (!Array.isArray(f) || f.length > 1000 || !f.every((s) => typeof s === "string" && SYMBOL.test(s))) return undefined;
  return [...new Set(f as string[])].sort();
}

// ── RS ──

type RsMetaRow = { updated_at: string; status: RsMeta["status"]; benchmark: string | null; benchmark_name: string | null; as_of: string | null };

/** The tab's meta row, read as the member: the gate, the scan time for the cache key, and what the tab shows. */
export async function rsGate(exchange: Exchange): Promise<RsMeta | null> {
  const { data, error } = await (await memberClient())
    .from("rs_meta")
    .select("updated_at, status, benchmark, benchmark_name, as_of")
    .eq("exchange", exchange)
    .maybeSingle();
  const m = data as RsMetaRow | null;
  if (error || !m?.updated_at) return null;
  return { updatedAt: m.updated_at, status: m.status, benchmark: m.benchmark, benchmarkName: m.benchmark_name, asOf: m.as_of };
}

export const cachedRs = unstable_cache(
  async (exchange: Exchange, tf: Timeframe, filters: RsFilters, fno: string[] | null, _scan: string): Promise<RsRow[]> => {
    const supabase = await serverClient();
    const read = (columns: string) => Promise.all(Array.from({ length: Math.ceil(RS_LIMIT / 1000) }, (_, i) => rsPage(supabase, exchange, filters, fno, tf, i, columns)));
    const [columns, ...fewer] = extraColumns(tf, filters.line);
    let pages = await read(columns);
    for (const cols of fewer) if (pages.some((p) => missingColumn(p.error))) pages = await read(cols);
    const failed = pages.find((p) => p.error);
    if (failed) throw new Error(failed.error!.message); // not cached: the browser reads it itself
    return pages.flatMap((p) => (p.data ?? []) as unknown as RsDb[]).map((r) => rsRow(exchange, r));
  },
  ["rs-feed-v2"],
  { revalidate: 86_400 },
);

// ── RT ──

/** RT has no meta row of its own: the screener's (members only) is the gate, and the scan's time. */
export async function rtGate(exchange: Exchange): Promise<string | null> {
  const { data, error } = await (await memberClient()).from("feed_meta").select("updated_at").eq("exchange", exchange).maybeSingle();
  return error || !data?.updated_at ? null : String(data.updated_at);
}

// Retests can change between screener scans, so a cached list is also refreshed every 15 minutes.
export const cachedRt = unstable_cache(
  async (exchange: Exchange, tf: Timeframe, _scan: string): Promise<RtRow[]> => {
    const { data, error } = await (await serverClient())
      .from(tf === "W" ? "retests_weekly" : "retests")
      .select("*")
      .eq("exchange", exchange)
      .order("touch_date", { ascending: false })
      .order("symbol", { ascending: true })
      .limit(1000);
    if (error) throw new Error(error.message);
    return ((data ?? []) as RtDb[]).map(rtRow);
  },
  ["rt-feed-v1"],
  { revalidate: 900 },
);
