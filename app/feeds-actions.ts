"use server";

import { isDemo } from "@/lib/config";
import { cachedRs, cachedRt, okExchange, okFilters, okFno, okTf, rsGate, rtGate } from "@/lib/feeds-server";
import { DEFAULT_RS_FILTERS, type RsMeta, type RsRow } from "@/lib/rs";
import { onePerStock, type RtRow } from "@/lib/retest";
import { onLatestDay, type TodayCounts } from "@/lib/today";

/** RS readings from the shared cache. `ok: false`: the browser reads the database itself. */
export async function rsFeed(exchangeIn: unknown, filtersIn: unknown, fnoIn: unknown, tfIn: unknown): Promise<{ ok: true; rows: RsRow[]; meta: RsMeta } | { ok: false }> {
  const filters = okFilters(filtersIn);
  const fno = okFno(fnoIn);
  if (isDemo || !okExchange(exchangeIn) || !filters || fno === undefined) return { ok: false };
  try {
    const meta = await rsGate(exchangeIn);
    if (!meta) return { ok: false };
    return { ok: true, rows: await cachedRs(exchangeIn, okTf(tfIn), filters, fno, meta.updatedAt), meta };
  } catch (e) {
    console.error("rs cache:", e);
    return { ok: false };
  }
}

/** Retests from the shared cache. `ok: false`: the browser reads the database itself. */
export async function rtFeed(exchangeIn: unknown, tfIn: unknown): Promise<{ ok: true; rows: RtRow[] } | { ok: false }> {
  if (isDemo || !okExchange(exchangeIn)) return { ok: false };
  try {
    const scan = await rtGate(exchangeIn);
    if (!scan) return { ok: false };
    return { ok: true, rows: await cachedRt(exchangeIn, okTf(tfIn), scan) };
  } catch (e) {
    console.error("rt cache:", e);
    return { ok: false };
  }
}

/**
 * Today's numbers: retests on the latest day and stocks with a new RS line high. Counted from the same
 * cached lists the tabs use, behind the same member checks; the lists themselves aren't sent. A null
 * means it can't be said (the RS tab is off, or the read failed).
 */
export async function todayCounts(exchangeIn: unknown): Promise<TodayCounts> {
  if (isDemo || !okExchange(exchangeIn)) return { rt: null, rs: null };
  const rt = async () => {
    const scan = await rtGate(exchangeIn);
    return scan ? onLatestDay(onePerStock(await cachedRt(exchangeIn, "D", scan)).map((r) => r.touchDate)) : null;
  };
  const rs = async () => {
    const meta = await rsGate(exchangeIn);
    // okFilters: the same shape, so the same cache entry, as the RS tab's first list.
    return meta?.asOf ? { day: meta.asOf, n: (await cachedRs(exchangeIn, "D", okFilters(DEFAULT_RS_FILTERS)!, null, meta.updatedAt)).length } : null;
  };
  const failed = (e: unknown) => {
    console.error("today counts:", e);
    return null;
  };
  const [a, b] = await Promise.all([rt().catch(failed), rs().catch(failed)]);
  return { rt: a, rs: b };
}
