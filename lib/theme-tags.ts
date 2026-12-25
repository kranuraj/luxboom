"use client";

import { createClient } from "@/lib/supabase/client";
import { fetchThemes } from "@/lib/themes-query";
import type { ThemeFeed, ThemeState } from "@/lib/themes";

// Which themes a stock belongs to (NSE). Shared by the screener's tags and filter, the theme's stock
// list and the chart, so the readings are downloaded once per visit, not once per tab.

export type ThemeTag = { id: number; name: string; state: ThemeState; score: number; rank: number };
export type ThemeIndex = {
  /** Every theme, strongest first. */
  list: ThemeTag[];
  /** A stock's themes, main one (the strongest) first. */
  of: Map<string, ThemeTag[]>;
};

const FRESH_MS = 10 * 60 * 1000;

type Kept<T> = { value: Promise<T>; at: number } | null;
let feedKept: Kept<ThemeFeed | null> = null;
let namesKept: Kept<ThemeIndex> = null;

export function buildIndex(themes: (ThemeTag & { symbols: string[] })[]): ThemeIndex {
  const sorted = [...themes].sort((a, b) => a.rank - b.rank || b.score - a.score || a.name.localeCompare(b.name));
  const of = new Map<string, ThemeTag[]>();
  const list = sorted.map(({ symbols, ...tag }) => {
    for (const s of new Set(symbols)) of.set(s, [...(of.get(s) ?? []), tag]);
    return tag;
  });
  return { list, of };
}

/** The theme readings, kept for 10 minutes. A failed load isn't kept: the next ask tries again. */
export function sharedThemes(demo: boolean): Promise<ThemeFeed | null> {
  if (feedKept && Date.now() - feedKept.at < FRESH_MS) return feedKept.value;
  const value = fetchThemes(demo).catch((e) => {
    feedKept = null;
    throw e;
  });
  feedKept = { value, at: Date.now() };
  return value;
}

/** Theme tags from the full readings (the screener's tabs). */
export async function loadThemeIndex(demo: boolean): Promise<ThemeIndex> {
  const feed = await sharedThemes(demo);
  return buildIndex((feed?.themes ?? []).map((t) => ({ id: t.id, name: t.name, state: t.state, score: t.score, rank: t.rank, symbols: t.stocks.map((s) => s.symbol) })));
}

/** Only the names, for the chart: the baskets and the latest daily record, a few KB instead of the
 *  full readings. Members see nothing here unless the admin shows them the themes (database rule). */
export function loadThemeNames(demo: boolean): Promise<ThemeIndex> {
  if (demo || (feedKept && Date.now() - feedKept.at < FRESH_MS)) return loadThemeIndex(demo);
  if (namesKept && Date.now() - namesKept.at < FRESH_MS) return namesKept.value;
  const value = (async () => {
    const sb = createClient();
    const [baskets, latest] = await Promise.all([
      sb.from("themes").select("id, name, symbols"),
      sb.from("theme_history").select("data->themes").eq("exchange", "NSE").order("day", { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (baskets.error) throw baskets.error;
    if (latest.error) throw latest.error;
    const readings = new Map(((latest.data as { themes?: ThemeTag[] } | null)?.themes ?? []).map((t) => [t.id, t]));
    return buildIndex(
      ((baskets.data ?? []) as { id: number; name: string; symbols: string[] }[]).flatMap((b) => {
        const r = readings.get(b.id);
        // A theme added since the last scan has no reading yet: it shows after the next one.
        return r ? [{ id: b.id, name: b.name, state: r.state, score: r.score, rank: r.rank, symbols: b.symbols ?? [] }] : [];
      }),
    );
  })().catch((e) => {
    namesKept = null;
    throw e;
  });
  namesKept = { value, at: Date.now() };
  return value;
}

/** A theme filter: only stocks in one of `inc` (when any), and none in `exc`. */
export type ThemePick = { inc: number[]; exc: number[] };
export const NO_THEMES: ThemePick = { inc: [], exc: [] };
export const goodPick = (p: ThemePick) => [p?.inc, p?.exc].every((l) => Array.isArray(l) && l.every((n) => typeof n === "number"));

/** Leaves out themes that no longer exist, so a kept filter can't hide everything out of sight. */
export function livePick(pick: ThemePick, index: ThemeIndex | null): ThemePick {
  if (!index) return NO_THEMES;
  const known = new Set(index.list.map((t) => t.id));
  return { inc: pick.inc.filter((id) => known.has(id)), exc: pick.exc.filter((id) => known.has(id)) };
}

export function inPick(tags: ThemeTag[] | undefined, pick: ThemePick): boolean {
  if (pick.exc.length && tags?.some((t) => pick.exc.includes(t.id))) return false;
  return pick.inc.length === 0 || Boolean(tags?.some((t) => pick.inc.includes(t.id)));
}
