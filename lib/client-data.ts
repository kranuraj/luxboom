"use client";

import { ALL_CHART_LINKS, type ChartLink, DEFAULT_LOOKBACK_DAYS, parseChartLinks, parseExchanges } from "@/lib/config";
import { addDays, todayIST } from "@/lib/dates";
import { sampleMeta, samplePeople, sampleRows } from "@/lib/sample";
import { displayLogin } from "@/lib/members";
import { DEFAULT_RS_BENCHMARK } from "@/lib/rs";
import { fetchExchange } from "@/lib/signals-query";
import { createClient } from "@/lib/supabase/client";
import type { Exchange, FeedMeta, Person, SignalRow, Viewer } from "@/lib/types";

/** Weekly signals are kept for at least this long. */
export const WEEKLY_LOOKBACK_DAYS = 365;

export type Feed = { rows: SignalRow[]; meta: FeedMeta | null; at: number };
export type Me = {
  viewer: Viewer | null;
  isAdmin: boolean;
  lookbackDays: number;
  exchanges: Exchange[];
  /** A newer Terms of use has been published since this person last agreed. */
  termsOutdated: boolean;
  /** Members see the Themes tab (admins always do). */
  themesVisible: boolean;
  /** Members see the RS tab (admins always do), and the RS benchmark. */
  rsVisible: boolean;
  rsBenchmark: { symbol: string; name: string };
  /** Which charts a stock name opens (admin setting). */
  chartLinks: ChartLink[];
  /** LuxSuper's channel in the screeners' small charts (Admin → Settings → Charts). */
  miniLuxSuper?: boolean;
  /** Market holidays from 10 days ago on (NSE list, also used for BSE). */
  holidays: { day: string; name: string | null }[];
};

// Kept for the life of the browser tab, so moving between pages (admin → screener) is instant.
export const cache: { me?: Me; feeds: Partial<Record<Exchange, Feed>>; weekly: Partial<Record<Exchange, Feed>>; people?: Person[] } = {
  feeds: {},
  weekly: {},
};

/** Data newer than this is shown without reloading in the background. */
export const FRESH_MS = 2 * 60 * 1000;

/** The browser is no longer signed in (the session ended, e.g. a newer sign-in on other devices). */
export const SIGNED_OUT = Object.assign(new Error("signed out"), { code: "signed_out" });

export async function loadMe(demo: boolean): Promise<Me> {
  if (demo) {
    return {
      viewer: { id: "demo", name: "Demo", email: null },
      isAdmin: true,
      lookbackDays: DEFAULT_LOOKBACK_DAYS,
      exchanges: parseExchanges(null),
      termsOutdated: false,
      themesVisible: true,
      rsVisible: true,
      rsBenchmark: DEFAULT_RS_BENCHMARK,
      chartLinks: [...ALL_CHART_LINKS],
      holidays: [],
    };
  }

  const supabase = createClient();
  // The session is read from the browser; no network trip. If the browser has lost it (the short-lived
  // token lapsed while the tab was open), refresh it once before reading anything.
  let { data: session } = await supabase.auth.getSession();
  if (!session.session) ({ data: session } = await supabase.auth.refreshSession());
  const user = session.session?.user;
  if (!user) {
    forgetMeSnapshot();
    throw SIGNED_OUT;
  }

  type Profile = { is_admin?: boolean; full_name?: string | null; terms_version?: number | null };
  const [profileResult, settings, latestTerms, holidayRows] = await Promise.all([
    user ? supabase.from("profiles").select("*").eq("id", user.id).maybeSingle() : null,
    supabase.from("settings").select("key, value").in("key", ["lookback_days", "exchanges", "themes_visible", "rs_visible", "rs_benchmark", "chart_links", "mini_luxsuper"]),
    supabase.from("terms_documents").select("version").order("version", { ascending: false }).limit(1).maybeSingle(),
    // Optional: before supabase/holidays.sql is run this fails, and the site works as before.
    supabase.from("market_holidays").select("day, name").eq("exchange", "NSE").gte("day", addDays(todayIST(), -10)).order("day").limit(60),
  ]);
  // A failed read would otherwise be remembered as "not an admin, default settings" for the whole visit.
  if (profileResult?.error) throw profileResult.error;
  // Refused as a visitor who isn't signed in (42501): the sign-in ended, e.g. on another device.
  if (settings.error) {
    if (settings.error.code === "42501") forgetMeSnapshot();
    throw settings.error.code === "42501" ? SIGNED_OUT : settings.error;
  }
  const profile = (profileResult?.data ?? null) as Profile | null;

  const setting = (key: string) => settings.data?.find((s) => s.key === key)?.value;
  const days = Number(setting("lookback_days"));
  const latest = latestTerms.data?.version as number | undefined;
  const me: Me = {
    viewer: user ? { id: user.id, name: profile?.full_name ?? null, email: displayLogin(user.email) } : null,
    isAdmin: Boolean(profile?.is_admin),
    lookbackDays: Number.isFinite(days) && days > 0 ? days : DEFAULT_LOOKBACK_DAYS,
    exchanges: parseExchanges(setting("exchanges")),
    termsOutdated: Boolean(profile && latest != null && "terms_version" in profile && (profile.terms_version ?? 0) < latest),
    themesVisible: setting("themes_visible") === true,
    rsVisible: setting("rs_visible") === true,
    rsBenchmark: parseBenchmark(setting("rs_benchmark")),
    chartLinks: parseChartLinks(setting("chart_links")),
    miniLuxSuper: setting("mini_luxsuper") !== false,
    holidays: holidayRows.error ? [] : ((holidayRows.data ?? []) as { day: string; name: string | null }[]),
  };
  saveMeSnapshot(me);
  return me;

}

let loadingMe: Promise<Me> | null = null;
/** The profile and settings, read once and shared by everything on the page that needs them. Clear `cache.me` for a fresh copy. */
export function sharedMe(demo: boolean): Promise<Me> {
  if (cache.me) return Promise.resolve(cache.me);
  loadingMe ??= loadMe(demo)
    .then((m) => (cache.me = m))
    .finally(() => (loadingMe = null));
  return loadingMe;
}

function parseBenchmark(value: unknown): { symbol: string; name: string } {
  const v = value as { symbol?: unknown; name?: unknown } | null | undefined;
  return v && typeof v.symbol === "string" && typeof v.name === "string" ? { symbol: v.symbol, name: v.name } : DEFAULT_RS_BENCHMARK;
}

/** `onFirst`: the newest page of signals, as soon as it arrives (the full list follows). */
export async function loadFeed(
  demo: boolean,
  exchange: Exchange,
  lookbackDays: number,
  onFirst?: (rows: SignalRow[]) => void,
): Promise<Feed> {
  if (demo) return { rows: sampleRows(exchange, lookbackDays), meta: sampleMeta(), at: Date.now() };
  const since = addDays(todayIST(), -lookbackDays);
  const { rows, meta } = await fetchExchange(createClient(), exchange, since, "signals", onFirst);
  return { rows, meta, at: Date.now() };
}

/** Weekly-candle signals (signals_weekly), for at least a year. */
export async function loadWeeklyFeed(demo: boolean, exchange: Exchange, lookbackDays: number): Promise<Feed> {
  const days = Math.max(lookbackDays, WEEKLY_LOOKBACK_DAYS);
  if (demo) {
    // Sample data: the daily sample, thinned, stands in for weekly signals.
    const rows = sampleRows(exchange, lookbackDays).filter((_, i) => i % 3 === 0).map((r) => ({ ...r, id: `W-${r.id}` }));
    return { rows, meta: sampleMeta(), at: Date.now() };
  }
  const { rows, meta } = await fetchExchange(createClient(), exchange, addDays(todayIST(), -days), "signals_weekly");
  return { rows, meta, at: Date.now() };
}

/** Everyone's profile, for the admin. The database only returns all rows to admins. */
export async function loadPeople(demo: boolean): Promise<Person[]> {
  if (demo) return samplePeople();
  const { data, error } = await createClient().from("profiles").select("*").order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((p) => ({
    username: null,
    expires_at: null,
    full_name: null,
    tradingview_username: null,
    ...p,
  })) as Person[];
}

// The last profile and settings this browser loaded, so a refresh paints the same avatar, tabs and
// links at once instead of a guest face first (the fresh copy replaces it a moment later). Kept on
// this device only, without the email; never used to decide access (the database does that).
const ME_KEY = "lb_me";
function saveMeSnapshot(m: Me) {
  try {
    const keep = { ...m, viewer: m.viewer ? { id: m.viewer.id, name: m.viewer.name, email: null } : null, termsOutdated: false };
    window.localStorage.setItem(ME_KEY, JSON.stringify(keep));
  } catch {
    // private mode: nothing kept
  }
}
export function forgetMeSnapshot() {
  try {
    window.localStorage.removeItem(ME_KEY);
  } catch {
    // ignore
  }
}
/** The last profile saved on this device, for the first paint only. */
export function readMeSnapshot(): Me | undefined {
  try {
    const m = JSON.parse(window.localStorage.getItem(ME_KEY) ?? "null") as Me | null;
    if (!m || typeof m !== "object" || !Array.isArray(m.exchanges) || !Array.isArray(m.chartLinks) || !Array.isArray(m.holidays)) return undefined;
    return { ...m, termsOutdated: false };
  } catch {
    return undefined;
  }
}
