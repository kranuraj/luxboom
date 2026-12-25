// The small charts' prices: a few stocks per request, each stock asked for once a visit. The grid view asks
// for the cards near the screen; Today draws a line of closes from the same data.
import { useEffect, useState } from "react";
import type { miniCharts } from "@/app/chart/actions";
import { MINI_BATCH, type MiniChart } from "@/lib/chart/mini";

export type Result = MiniChart | "none" | "limited" | "off";
export const results = new Map<string, Result>();
const waiting = new Map<string, Set<(r: Result) => void>>();
let queue: { key: string; exchange: string; symbol: string; tf: string }[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let inFlight = 0;
export const keyOf = (ex: string, sym: string, tf: string) => `${ex}:${sym}:${tf}`;

function settle(key: string, r: Result) {
  if (r !== "limited") results.set(key, r);
  waiting.get(key)?.forEach((f) => f(r));
  waiting.delete(key);
  while (results.size > 400)
    results.delete(results.keys().next().value as string);
}

function flush() {
  timer = null;
  while (queue.length && inFlight < 3) {
    const head = queue[0];
    const batch = queue
      .filter((q) => q.exchange === head.exchange && q.tf === head.tf)
      .slice(0, MINI_BATCH);
    queue = queue.filter((q) => !batch.includes(q));
    inFlight++;
    const q = new URLSearchParams({ ex: head.exchange, tf: head.tf, s: batch.map((b) => b.symbol).join(",") });
    fetch(`/chart/minis?${q}`, { cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw new Error(`minis ${r.status}`);
        return r.json() as Promise<Awaited<ReturnType<typeof miniCharts>>>;
      })
      .then((res) => {
        if (!res.ok)
          return batch.forEach((b) =>
            settle(b.key, res.reason === "bad" ? "none" : res.reason),
          );
        const got = new Map(res.charts.map((c) => [c.symbol, c]));
        batch.forEach((b) => settle(b.key, got.get(b.symbol) ?? "none"));
      })
      .catch(() => batch.forEach((b) => settle(b.key, "none")))
      .finally(() => {
        inFlight--;
        if (queue.length && !timer) timer = setTimeout(flush, 0);
      });
  }
}

export function request(
  exchange: string,
  symbol: string,
  tf: string,
  done: (r: Result) => void,
) {
  const key = keyOf(exchange, symbol, tf);
  const hit = results.get(key);
  if (hit) return (done(hit), () => undefined);
  const set = waiting.get(key) ?? new Set();
  set.add(done);
  if (!waiting.has(key)) {
    waiting.set(key, set);
    queue.push({ key, exchange, symbol, tf });
    if (!timer) timer = setTimeout(flush, 30);
  }
  return () => {
    set.delete(done);
    // Scrolled past before it was asked for: not needed any more.
    if (!set.size) {
      waiting.delete(key);
      queue = queue.filter((q) => q.key !== key);
    }
  };
}

/** The daily closes of a stock, oldest first: null while loading, or when there is no chart to show. */
export function useCloses(exchange: string, symbol: string, bars: number): number[] | null {
  const [res, setRes] = useState<Result | null>(null);
  useEffect(() => {
    setRes(null);
    return request(exchange, symbol, "D", setRes);
  }, [exchange, symbol]);
  return res && typeof res !== "string" && res.c.length > 1 ? res.c.slice(-bars) : null;
}
