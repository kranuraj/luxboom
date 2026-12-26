import type { MarketHealth, Theme } from "@/lib/themes";
import type { Exchange } from "@/lib/types";

/** The latest day in a list, and how many stocks are on it. */
export type DayCount = { day: string; n: number };
export type TodayCounts = { rt: DayCount | null; rs: DayCount | null };

/** How many fall on the latest day. */
export function onLatestDay(days: (string | null)[]): DayCount | null {
  const day = days.reduce<string | null>((max, d) => (d && (!max || d > max) ? d : max), null);
  return day ? { day, n: days.filter((d) => d === day).length } : null;
}

/** The market in two short sentences, from the health checks (scanner/health.py; highs and lows over 5 sessions). */
export function healthSentence(h: MarketHealth): string {
  const a50 = h.a50.at(-1);
  const start = h.checks.highs ? "New highs lead new lows." : "New lows lead new highs.";
  if (a50 == null) return start;
  return `${start} ${h.checks.above50 ? "" : "Only "}${Math.round(a50)}% of stocks are above their 50-day average.`;
}

/**
 * The themes worth a look today: ahead of Nifty over the month or catching up, and gaining strength this week
 * (Leading and Emerging), in the Themes tab's own order. Themes losing strength are left out, however high they rank.
 */
export function risingThemes(themes: Theme[]): Theme[] {
  return themes.filter((t) => t.state === "leading" || t.state === "emerging").sort((a, b) => a.rank - b.rank || b.score - a.score);
}

/** Why this theme, in a few words: setups waiting in it, places gained in the week, and how many of its stocks take part. */
export function themeReason(t: Theme, setups: number): string {
  const up = t.rankW == null ? 0 : t.rankW - t.rank;
  const first = setups ? `${setups} ${setups === 1 ? "setup" : "setups"}` : up > 0 ? `Up ${up} ${up === 1 ? "place" : "places"}` : null;
  return [first, `${t.breadth50}% above 50-day`].filter(Boolean).join(" · ");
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
