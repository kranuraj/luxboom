// Charts opened in this tab, kept for a short while so going back to a stock (or to one that was
// pressed a moment ago) is instant. Each member's own data in their own tab only; nothing is stored.
import type { chartData } from "@/app/chart/actions";

type Result = Awaited<ReturnType<typeof chartData>>;
type Entry = { at: number; res: Promise<Result> };

const MAX = 24;
/** Shown straight away and not asked for again for this long. */
const FRESH_MS = 60_000;
/** Shown straight away, then refreshed in the background. */
const KEEP_MS = 10 * 60_000;
const cache = new Map<string, Entry>();

const keyOf = (ex: string, sym: string, tf: string, bench?: string) => `${ex}:${sym}:${tf}:${bench ?? ""}`;

function fetchInto(key: string, ex: string, sym: string, tf: string, bench?: string): Entry {
  const q = new URLSearchParams({ ex, sym, tf, ...(bench ? { bench } : {}) });
  const res: Promise<Result> = fetch(`/chart/data?${q}`, { cache: "no-store" }).then((r) => {
    if (!r.ok) throw new Error(`chart ${r.status}`);
    return r.json() as Promise<Result>;
  });
  const entry = { at: Date.now(), res };
  cache.set(key, entry);
  // A refusal (hourly limit, no candles) or an error is never kept.
  res.then(
    (r) => {
      if (!r.ok && cache.get(key) === entry) cache.delete(key);
    },
    () => cache.get(key) === entry && cache.delete(key),
  );
  while (cache.size > MAX) cache.delete(cache.keys().next().value as string);
  return entry;
}

/**
 * The chart, from this tab's memory when it was opened in the last few minutes (refreshed behind the
 * scenes when older than a minute), otherwise from the server. Requests for the same chart are shared.
 */
export function cachedChart(ex: string, sym: string, tf: string, bench?: string): Promise<Result> {
  const key = keyOf(ex, sym, tf, bench);
  const hit = cache.get(key);
  const age = hit ? Date.now() - hit.at : Infinity;
  if (hit && age < KEEP_MS) {
    // Most recently used last, so the oldest is the one dropped.
    cache.delete(key);
    cache.set(key, hit);
    if (age > FRESH_MS) {
      // Refresh for next time; this time the kept chart shows at once.
      hit.res.then((r) => r.ok && fetchInto(key, ex, sym, tf, bench), () => undefined);
    }
    return hit.res;
  }
  return fetchInto(key, ex, sym, tf, bench).res;
}

/** Start loading a chart the member is pressing on (it opens on release, a moment later). */
export function prefetchChart(ex: string, sym: string, tf: string, bench?: string) {
  const hit = cache.get(keyOf(ex, sym, tf, bench));
  if (hit && Date.now() - hit.at < FRESH_MS) return;
  fetchInto(keyOf(ex, sym, tf, bench), ex, sym, tf, bench).res.catch(() => undefined);
}
