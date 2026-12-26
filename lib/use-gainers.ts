import { useEffect, useState } from "react";
import { type Gainers, pickGainers } from "@/lib/gainers";
import { useLivePrices } from "@/lib/live-prices";

async function sample(): Promise<Gainers> {
  const [{ sampleRs }] = await Promise.all([import("@/lib/sample-rs")]);
  const all = sampleRs("NSE").rows;
  const day = all.reduce((max, r) => (r.day > max ? r.day : max), "");
  const seen = new Set<string>();
  const stocks = all
    .filter((r) => r.day === day && !seen.has(r.symbol) && seen.add(r.symbol))
    .map((r) => ({ symbol: r.symbol, name: r.name, close: r.ltp ?? r.close, change: r.dayChange, rvol: r.rvol, fromHigh: r.fromHigh52 }));
  const prices = Object.fromEntries(stocks.map((s, i) => [s.symbol, [s.close ?? 0, s.change ?? 0, s.close ?? 0, s.close ?? 0, 12 + ((i * 37) % 420)]]));
  return pickGainers({ day, at: `${day}T10:30:00Z`, stocks }, { day, at: `${day}T10:05:00Z`, prices }, {})!;
}

const FRESH_MS = 5 * 60_000;
let kept: { key: string; at: number; value: Promise<Gainers | null> } | null = null;

function load(demo: boolean, key: string): Promise<Gainers | null> {
  if (kept && kept.key === key && Date.now() - kept.at < FRESH_MS) return kept.value;
  const value = demo ? sample() : import("@/lib/ask").then((m) => m.topGainers());
  const mine = { key, at: Date.now(), value };
  kept = mine;
  value.catch(() => kept === mine && (kept = null)); // the next visit asks again
  return value;
}

/** The day's gainers: undefined while loading, null when they can't be had. Newer with every 15-minute price. */
export function useGainers(demo: boolean, scannedAt: string | null): Gainers | null | undefined {
  const [got, setGot] = useState<Gainers | null | undefined>(undefined);
  const key = `${useLivePrices(demo)?.asOf ?? ""}|${scannedAt ?? ""}`;
  useEffect(() => {
    let on = true;
    load(demo, key).then(
      (g) => on && setGot(g),
      () => on && setGot((had) => had ?? null), // what is on screen stays
    );
    return () => {
      on = false;
    };
  }, [demo, key]);
  return got;
}
