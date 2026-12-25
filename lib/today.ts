import type { MarketHealth } from "@/lib/themes";
import type { Exchange } from "@/lib/types";

/** The latest day in a list, and how many stocks are on it. */
export type DayCount = { day: string; n: number };
export type TodayCounts = { rt: DayCount | null; rs: DayCount | null };

/** How many fall on the latest day. */
export function onLatestDay(days: (string | null)[]): DayCount | null {
  const day = days.reduce<string | null>((max, d) => (d && (!max || d > max) ? d : max), null);
  return day ? { day, n: days.filter((d) => d === day).length } : null;
}

/** The market in one sentence, from the health checks (scanner/health.py). */
export function healthSentence(h: MarketHealth): string {
  const a50 = h.a50.at(-1);
  const highs = h.checks.highs ? "more stocks made new highs than lows" : "more stocks made new lows than highs";
  const start = `Over the last 5 sessions, ${highs}`;
  if (a50 == null) return `${start}.`;
  const above = `${h.checks.above50 ? "" : "only "}${Math.round(a50)}% of stocks are above their 50-day average`;
  return `${start}, ${h.checks.highs === h.checks.above50 ? "and" : "but"} ${above}.`;
}

const FRESH_MS = 5 * 60 * 1000;
const kept = new Map<string, { at: number; value: Promise<TodayCounts> }>();

/** Retests and new strength highs, as numbers only (the lists themselves load when opened). */
export function fetchTodayCounts(exchange: Exchange, demo: boolean): Promise<TodayCounts> {
  const had = kept.get(exchange);
  if (had && Date.now() - had.at < FRESH_MS) return had.value;
  const value = (async (): Promise<TodayCounts> => {
    if (!demo) return (await import("@/lib/ask")).todayCounts(exchange);
    const [{ fetchRetests }, { fetchRs }, { DEFAULT_RS_FILTERS }] = await Promise.all([import("@/lib/retest"), import("@/lib/rs-query"), import("@/lib/rs")]);
    const [rt, rs] = await Promise.all([fetchRetests(exchange, "D", true), fetchRs(exchange, DEFAULT_RS_FILTERS, true)]);
    return { rt: onLatestDay(rt.map((r) => r.touchDate)), rs: rs.meta?.asOf ? { day: rs.meta.asOf, n: rs.rows.length } : null };
  })().catch((e) => {
    kept.delete(exchange); // the next visit asks again
    throw e;
  });
  kept.set(exchange, { at: Date.now(), value });
  return value;
}
