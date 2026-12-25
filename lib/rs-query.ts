"use client";

import { cleanRatings, RS_RATINGS, ratingOf, type RsFilters, type RsMeta, type RsRow, type ScoreFilter } from "@/lib/rs";
import { extraColumns, missingColumn, rsPage, toRow, type DbRow } from "@/lib/rs-shared";
import { withSignalAdr } from "@/lib/signal-adr";
import { sampleRs } from "@/lib/sample-rs";
import { createClient } from "@/lib/supabase/client";
import { rsFeed } from "@/lib/ask";
import type { Exchange, Timeframe } from "@/lib/types";

export { RS_LIMIT } from "@/lib/rs-shared";
import { RS_LIMIT } from "@/lib/rs-shared";

/** Whether a value passes a Trend Score / Momentum Score filter. */
export function scorePasses(v: number | null, f: ScoreFilter) {
  if (f.mode === "any") return true;
  if (v == null) return false;
  return f.mode === "min" ? v >= f.min : v >= f.min && v <= f.max;
}

/** The same filters, for rows already in hand (demo data). */
export function rowPasses(r: RsRow, f: RsFilters) {
  return scorePasses(r.ts, f.ts) && scorePasses(r.ms, f.ms) && f.flags.every((flag) => r[flag]) && RS_RATINGS.every(({ key }) => f.ratings?.[key] == null || (ratingOf(r, key) ?? -1) >= f.ratings[key]!);
}

export type RsResult = { rows: RsRow[]; meta: RsMeta | null; truncated: boolean };

/** The exchange's RS readings that pass the filters, newest session first, filtered in the database. */
/** `fno`: when given, only these symbols (the FnO filter). */
/** `timeframe`: "D" reads rs_daily, "W" rs_weekly (weekly candles). */
export async function fetchRs(
  exchange: Exchange,
  filters: RsFilters,
  demo: boolean,
  fno: string[] | null = null,
  timeframe: Timeframe = "D",
): Promise<RsResult> {
  filters = { ...filters, ratings: timeframe === "W" ? undefined : cleanRatings(filters.ratings) };
  if (demo) {
    const { rows, meta } = sampleRs(exchange, filters.line);
    const only = fno ? new Set(fno) : null;
    const passing = rows.filter((r) => rowPasses(r, filters) && (!only || only.has(r.symbol)));
    return { rows: passing, meta, truncated: false };
  }

  // The shared cache first (one read per scan for everyone); the database directly if it can't answer.
  const shared = await rsFeed(exchange, filters, fno, timeframe).catch(() => ({ ok: false as const }));
  if (shared.ok) {
    const rows = await withSignalAdr(exchange, shared.rows);
    return { rows, meta: shared.meta, truncated: rows.length >= RS_LIMIT };
  }

  const supabase = createClient();
  // The database returns at most 1,000 rows per request, so RS_LIMIT rows are read in parallel pages.
  const [columns, ...fewer] = extraColumns(timeframe, filters.line);
  const read = (cols: string) => Promise.all(Array.from({ length: Math.ceil(RS_LIMIT / 1000) }, (_, i) => rsPage(supabase, exchange, filters, fno, timeframe, i, cols)));
  // eslint-disable-next-line prefer-const
  let [pages, metaResult] = await Promise.all([
    read(columns),
    supabase.from("rs_meta").select("updated_at, status, benchmark, benchmark_name, as_of").eq("exchange", exchange).maybeSingle(),
  ]);
  // A column whose SQL hasn't been run yet: read again without it.
  for (const cols of fewer) if (pages.some((p) => missingColumn(p.error))) pages = await read(cols);
  const failed = pages.find((p) => p.error);
  if (failed) throw failed.error;
  const result = { data: pages.flatMap((p) => p.data ?? []) };
  if (metaResult.error) throw metaResult.error;

  const m = metaResult.data as
    | { updated_at: string; status: RsMeta["status"]; benchmark: string | null; benchmark_name: string | null; as_of: string | null }
    | null;
  const rows = await withSignalAdr(exchange, ((result.data ?? []) as unknown as DbRow[]).map((r) => toRow(exchange, r)));
  return {
    rows,
    meta: m ? { updatedAt: m.updated_at, status: m.status, benchmark: m.benchmark, benchmarkName: m.benchmark_name, asOf: m.as_of } : null,
    truncated: rows.length >= RS_LIMIT,
  };
}
