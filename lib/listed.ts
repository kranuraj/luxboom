// Recently listed NSE stocks (scanner/new_listings.py): listed within a year, the newest first.
import { useEffect, useState } from "react";

export type Listed = {
  symbol: string;
  name: string;
  /** Listing day, "2026-12-18". */
  date: string;
  price: number;
  /** The day's change, %; null on the listing day. */
  change: number | null;
  /** Since the first day's close, %. */
  since: number;
  /** % below its high since listing. */
  off: number;
  /** Crore traded a day, lately. */
  value: number;
  sme: boolean;
  /** Above its 10 and 20 day averages and within 10% of its high. */
  good: boolean;
};
type Row = { s: string; n: string; d: string; p: number; c: number | null; r: number; off: number; cr: number; sme: boolean; good: boolean };

export const fromRows = (rows: Row[]): Listed[] =>
  rows.map((r) => ({ symbol: r.s, name: r.n.replace(/[\s,]+(limited|ltd\.?)$/i, ""), date: r.d, price: r.p, change: r.c, since: r.r, off: r.off, value: r.cr, sme: r.sme, good: r.good }));

/** The ones doing well, those nearest their high first. */
export const doingWell = (all: Listed[]) => all.filter((l) => l.good).sort((a, b) => a.off - b.off || b.since - a.since);

/** Sample data: real stocks on made-up listing days. */
function sample(): Listed[] {
  const day = (ago: number) => new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10);
  return fromRows(
    (
      [
        ["RELIANCE", "Reliance Industries Limited", 4, 1.2, 8.4, 0.6, true],
        ["TCS", "Tata Consultancy Services Limited", 11, -0.4, -6.1, 14.2, false],
        ["HDFCBANK", "HDFC Bank Limited", 23, 2.6, 21.3, 2.1, true],
        ["ITC", "ITC Limited", 47, 0.3, 3.9, 7.5, true],
        ["INFY", "Infosys Limited", 90, -1.8, -18.0, 31.0, false],
      ] as const
    ).map(([s, n, ago, c, r, off, good]) => ({ s, n, d: day(ago), p: 1000 + r * 10, c, r, off, cr: 24, sme: false, good })),
  );
}

const FRESH_MS = 5 * 60_000;
let kept: { at: number; value: Promise<Listed[] | null> } | null = null;

function load(demo: boolean): Promise<Listed[] | null> {
  if (kept && Date.now() - kept.at < FRESH_MS) return kept.value;
  const value = demo
    ? Promise.resolve(sample())
    : import("@/lib/supabase/client").then(async ({ createClient }) => {
        // Beside the chart history: members while the chart is on. Missing until the first scan.
        const { data, error } = await createClient().storage.from("chart-history").download("NSE/_listed.json");
        return error || !data ? null : fromRows(JSON.parse(await data.text()) as Row[]);
      });
  const mine = { at: Date.now(), value };
  kept = mine;
  value.catch(() => kept === mine && (kept = null));
  return value;
}

/** undefined while loading; null when it can't be had. */
export function useListed(demo: boolean): Listed[] | null | undefined {
  const [got, setGot] = useState<Listed[] | null | undefined>(undefined);
  useEffect(() => {
    let on = true;
    load(demo).then(
      (l) => on && setGot(l),
      () => on && setGot((had) => had ?? null),
    );
    return () => {
      on = false;
    };
  }, [demo]);
  return got;
}
