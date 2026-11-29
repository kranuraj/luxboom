"use server";

import { isDemo } from "@/lib/config";
import { cachedRs, cachedRt, okExchange, okFilters, okFno, okTf, rsGate, rtGate } from "@/lib/feeds-server";
import type { RsMeta, RsRow } from "@/lib/rs";
import type { RtRow } from "@/lib/retest";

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
