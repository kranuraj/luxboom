import "server-only";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { CHART_RS_BENCHMARKS } from "@/lib/rs";
import type { ChartPayload, Exchange, Num } from "./payload";
import { unstable_cache } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dayToTime, type Candles, type Timeframe } from "./types";
import { buildPayload, miniFrom } from "./compose";
import { toMini } from "./mini";
import { isDemo } from "@/lib/config";
export { buildPayload, miniFrom };

// ── Loading ──────────────────────────────────────────────────────────────────

export const SYMBOL_RE = /^[A-Z0-9&._-]{1,40}$/;

type Row = { days: number[]; open: Num[]; high: Num[]; low: Num[]; close: Num[]; volume: Num[] };

/** Quarter rows → one candle series from `from` (epoch day) on. Missing prices drop the bar. */
function joinRows(rows: Row[], from = -Infinity): Candles {
  const c: Candles = { time: [], open: [], high: [], low: [], close: [], volume: [] };
  for (const r of rows) {
    r.days.forEach((d, k) => {
      const o = r.open[k], h = r.high[k], l = r.low[k], cl = r.close[k];
      if (d < from || o === null || h === null || l === null || cl === null) return;
      c.time.push(d * 86_400_000);
      c.open.push(o);
      c.high.push(h);
      c.low.push(l);
      c.close.push(cl);
      c.volume.push(r.volume[k] ?? NaN);
    });
  }
  return c;
}

/** The benchmark's closes, shared by every chart view on this server (see loadChart). */
const benchCache = new Map<string, { at: number; bench: { time: number[]; close: number[] } }>();
const BENCH_TTL_MS = 30 * 60 * 1000;

/** Live data: the stored candles, read with the member's own session (members-only rules apply). */
/** Chart opens a member may make per hour (1D / 1W switches and the quiet refresh count too). */
export const CHART_VIEWS_PER_HOUR = 150;

/**
 * Whether this visitor may open a chart now: "off" while the admin has switched LuxChart off
 * (admins can always open it), "limited" past the hourly limit, which stops a member scripting their
 * way through every stock's chart.
 */
// The LuxChart switch and who is an admin rarely change: kept for a minute on each server, so a chart
// open doesn't ask the database twice more. Switching LuxChart off takes effect within a minute.
const ACCESS_TTL_MS = 60_000;
let chartSwitch: { at: number; on: boolean | null } | null = null;
const adminFlags = new Map<string, { at: number; admin: boolean }>();

/** Charts each member opened in the last few minutes: the same one again is not another chart towards the
 *  limit (phones load the last chart ahead, so its tab opens at once), a few times over. */
const justOpened = new Map<string, Map<string, { at: number; again: number }>>();
const SAME_CHART_MS = 10 * 60_000;
const SAME_CHART_TIMES = 5;
export function openedAgain(userId: string, chart: string, now = Date.now()): boolean {
  const mine = justOpened.get(userId) ?? new Map<string, { at: number; again: number }>();
  const had = mine.get(chart);
  if (had && now - had.at < SAME_CHART_MS && had.again < SAME_CHART_TIMES) {
    had.again++;
    return true;
  }
  mine.delete(chart);
  mine.set(chart, { at: now, again: 0 });
  if (mine.size > 20) mine.delete(mine.keys().next().value as string);
  justOpened.set(userId, mine);
  if (justOpened.size > 5000) justOpened.delete(justOpened.keys().next().value as string);
  return false;
}

/** `chart`: which one, e.g. "NSE:TCS:D"; without it the use always counts. */
export async function chartAccess(chart?: string): Promise<"ok" | "off" | "limited"> {
  const { createClient } = await import("@/lib/supabase/server");
  const { chartLimit } = await import("@/lib/security");
  const supabase = await createClient();
  // The middleware has just checked this session with the server (and that it's still the member's
  // live one); the token's own claims, verified locally, say who it is without another round trip.
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub as string | undefined;
  if (!userId) return "off";
  const auth = { user: { id: userId } };
  const now = Date.now();
  const sw = chartSwitch && now - chartSwitch.at < ACCESS_TTL_MS ? chartSwitch : null;
  const ad = adminFlags.get(userId);
  const adFresh = ad && now - ad.at < ACCESS_TTL_MS ? ad : null;
  const [onRes, meRes] = await Promise.all([
    sw ? null : supabase.rpc("luxchart_on"),
    adFresh ? null : supabase.from("profiles").select("is_admin").eq("id", auth.user.id).maybeSingle(),
  ]);
  if (onRes) {
    // Unknown (before supabase/chart-links.sql, or an error): treated as on, and asked again next time.
    if (!onRes.error) chartSwitch = { at: now, on: onRes.data === false ? false : true };
  }
  const isAdmin = adFresh ? adFresh.admin : Boolean((meRes?.data as { is_admin?: boolean } | null)?.is_admin);
  if (!adFresh && meRes && !meRes.error) {
    adminFlags.set(userId, { at: now, admin: isAdmin });
    if (adminFlags.size > 5000) adminFlags.delete(adminFlags.keys().next().value as string);
  }
  if (isAdmin) return "ok";
  const on = onRes ? (onRes.error ? null : onRes.data) : sw!.on;
  if (on === false) return "off";
  if (chart && openedAgain(userId, chart, now)) return "ok";
  if (await chartLimit(userId, CHART_VIEWS_PER_HOUR)) return "ok";
  if (chart) justOpened.get(userId)?.delete(chart); // refused: not opened
  return "limited";
}

/** Whether the reader is an admin (for what is still being tried out on the chart). */
export async function chartAdmin(): Promise<boolean> {
  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub as string | undefined;
  if (!userId) return false;
  const known = adminFlags.get(userId);
  if (known && Date.now() - known.at < ACCESS_TTL_MS) return known.admin;
  const { data, error } = await supabase.from("profiles").select("is_admin").eq("id", userId).maybeSingle();
  return !error && (data as { is_admin?: boolean } | null)?.is_admin === true;
}

/** First stored quarter of a day (supabase/charts.sql: year × 10 + quarter). */
const periodOf = (day: string) => Number(day.slice(0, 4)) * 10 + Math.floor((Number(day.slice(5, 7)) - 1) / 3) + 1;

/** A stock's years before its stored quarters (supabase/chart-history.sql), or nothing. */
async function olderYears(supabase: SupabaseClient, exchange: string, symbol: string): Promise<Row | null> {
  const { data, error } = await supabase.storage.from("chart-history").download(`${exchange}/${symbol.replace("^", "_IDX_")}.json.gz`) // Storage refuses "^" (index symbols);
  if (error || !data) return null;
  try {
    const { gunzipSync } = await import("node:zlib");
    const raw = JSON.parse(gunzipSync(Buffer.from(await data.arrayBuffer())).toString("utf8")) as Row;
    return Array.isArray(raw.days) && Array.isArray(raw.close) ? raw : null;
  } catch {
    return null;
  }
}

/** The history file comes from another source than the stored candles (Yahoo vs NSE's own files):
 *  on the days both have, it's scaled to the stored closes (a median ratio), so there's no step at the
 *  join. Ratios within 0.5% are left alone. */
function alignOlder(older: Row, stored: Row[]) {
  const at = new Map<number, number>();
  for (const r of stored) r.days.forEach((d, k) => r.close[k] !== null && at.set(d, r.close[k]!));
  const ratios: number[] = [];
  older.days.forEach((d, k) => {
    const a = at.get(d);
    const b = older.close[k];
    if (a && b) ratios.push(a / b);
  });
  if (ratios.length < 5) return;
  ratios.sort((x, y) => x - y);
  const m = ratios[Math.floor(ratios.length / 2)];
  if (Math.abs(m - 1) < 0.005) return;
  const scale = (a: Num[]) => a.map((v) => (v === null ? null : v * m));
  older.open = scale(older.open);
  older.high = scale(older.high);
  older.low = scale(older.low);
  older.close = scale(older.close);
}

/**
 * `full`: the whole history (older stored quarters and the stock's history file), for when a member
 * scrolls back past the usual three years. The indicators are worked out over everything shown.
 */
type ChartInputs = {
  info: { exchange: Exchange; symbol: string; name: string | null; updatedAt: string | null; benchmark: string | null; rsRating?: number | null; rsRatings?: (number | null)[] | null };
  daily: Candles;
  bench: { time: number[]; close: number[] } | null;
  history: "more" | "all";
};

/** Replay steps: members while LuxChart is on (admins always), with a generous allowance counted in
 *  this server's memory (a step is not a chart view, and isn't logged). */
const replaySteps = new Map<string, number[]>();
export const REPLAY_STEPS_PER_HOUR = 3000;
export async function replayAccess(): Promise<"ok" | "off" | "limited"> {
  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  // The middleware has just checked this session with the server (and that it's still the member's
  // live one); the token's own claims, verified locally, say who it is without another round trip.
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub as string | undefined;
  if (!userId) return "off";
  const auth = { user: { id: userId } };
  const [{ data: on, error }, { data: me }] = await Promise.all([
    supabase.rpc("luxchart_on"),
    supabase.from("profiles").select("is_admin").eq("id", auth.user.id).maybeSingle(),
  ]);
  if ((me as { is_admin?: boolean } | null)?.is_admin) return "ok";
  if (!error && on === false) return "off";
  const now = Date.now();
  const steps = (replaySteps.get(auth.user.id) ?? []).filter((t) => now - t < 3_600_000);
  if (steps.length >= REPLAY_STEPS_PER_HOUR) return "limited";
  steps.push(now);
  replaySteps.set(auth.user.id, steps);
  return "ok";
}

/** The screener's mini charts: the same candles and LuxBoom as the chart, without the rest (RS, price
 *  action, patterns, volume), which a mini chart never shows. */
/** Several mini charts at once: one member check (the scan time) for the whole batch. */
export async function loadMinis(exchange: Exchange, symbols: string[], tf: Timeframe): Promise<(import("./mini").MiniChart | null)[]> {
  const scan = await scanStamp(exchange);
  return Promise.all(symbols.map((s) => loadMini(exchange, s, tf, scan).catch(() => null)));
}

export async function loadMini(exchange: Exchange, symbol: string, tf: Timeframe, known?: string | null): Promise<import("./mini").MiniChart | null> {
  const scan = known === undefined ? await scanStamp(exchange) : known;
  if (scan) {
    try {
      return await cachedMini(exchange, symbol, tf, scan);
    } catch (e) {
      console.error("chart cache:", e);
    }
  }
  const i = await chartInputs(exchange, symbol, false);
  return i ? toMini(miniFrom(exchange, i.info.symbol, i.daily, tf, i.bench)) : null;
}

export async function loadChart(exchange: Exchange, symbol: string, tf: Timeframe, full = false, compareWith?: string): Promise<ChartPayload | null> {
  return loadChartFor(exchange, symbol, tf, full, compareWith);
}

async function loadChartFor(exchange: Exchange, symbol: string, tf: Timeframe, full: boolean, compareWith?: string): Promise<ChartPayload | null> {
  // The usual chart (not the whole history): the same for every member until the next scan.
  const scan = full ? null : await scanStamp(exchange);
  if (scan) {
    try {
      return await cachedChart(exchange, symbol, tf, compareWith ?? "", scan);
    } catch (e) {
      console.error("chart cache:", e);
    }
  }
  const i = await chartInputs(exchange, symbol, full, compareWith);
  return i ? { ...buildPayload(i.info, i.daily, i.bench, tf), history: i.history } : null;
}

// ── Chart cache: each finished chart built once per stock per scan, shared by all members ──
//
// Every chart open used to read about three years of candles and work out every indicator again, though
// the result is the same for every member until the next scan. Now the finished chart is kept in
// Vercel's shared cache, keyed by stock, timeframe, LuxRS index and the scan's time (so a new scan starts
// fresh). Only after the member's own checks: the page and the server actions check access first, and
// scanStamp() reads the scan time with the member's own session, which the database allows members only
// (chart_meta: is_member(), LuxChart on). If that read fails, nothing comes from the cache.

/** The scan's time for this exchange, read as the member (null: not allowed, or not known). */
async function scanStamp(exchange: Exchange): Promise<string | null> {
  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { data, error } = await supabase.from("chart_meta").select("updated_at").eq("exchange", exchange).maybeSingle();
  if (error || !data?.updated_at) return null;
  return String(data.updated_at);
}

/** The server key's client, only ever used for these shared, already-permitted chart reads. */
async function cacheClient(): Promise<SupabaseClient> {
  const { createAdminClient } = await import("@/lib/supabase/admin");
  return createAdminClient() as unknown as SupabaseClient;
}

// The scan time is part of the key, so a new scan means new entries; the old ones age out after a day.
// PAYLOAD is part of it too: bump it whenever a release changes what a chart holds (a new pattern, a new
// indicator), so charts built by the release before are never served. Ordinary releases keep the cache
// warm (rebuilding every chart after every release made each first open take seconds).
const PAYLOAD = "p10-mini-dvrs";
const cachedChart = unstable_cache(
  async (exchange: Exchange, symbol: string, tf: Timeframe, compareWith: string, _scan: string): Promise<ChartPayload | null> => {
    const i = await chartInputs(exchange, symbol, false, compareWith || undefined, await cacheClient());
    return i ? { ...buildPayload(i.info, i.daily, i.bench, tf), history: i.history } : null;
  },
  ["chart-v1", PAYLOAD],
  { revalidate: 86_400 },
);

const cachedMini = unstable_cache(
  async (exchange: Exchange, symbol: string, tf: Timeframe, _scan: string): Promise<import("./mini").MiniChart | null> => {
    const i = await chartInputs(exchange, symbol, false, undefined, await cacheClient());
    return i ? toMini(miniFrom(exchange, i.info.symbol, i.daily, tf, i.bench)) : null;
  },
  ["chart-mini-v4", PAYLOAD],
  { revalidate: 86_400 },
);

// ── Replay: every indicator worked out on the candles up to the replayed bar only ──

/** A replay steps bar by bar: the stock's candles are kept here for a while instead of being read
 *  again on every step (only after the member's access is checked). */
const replayCache = new Map<string, { at: number; inputs: ChartInputs }>();
const REPLAY_TTL_MS = 10 * 60 * 1000;

/** The chart as it stood when the bar before `until` (epoch ms, exclusive) closed. */
export async function loadReplay(exchange: Exchange, symbol: string, tf: Timeframe, until: number, full = false, compareWith?: string): Promise<ChartPayload | null> {
  const key = `${exchange}:${symbol}:${full ? "all" : "win"}:${compareWith ?? ""}`;
  let hit = replayCache.get(key);
  if (!hit || Date.now() - hit.at > REPLAY_TTL_MS) {
    const inputs = await chartInputs(exchange, symbol, full, compareWith);
    if (!inputs) return null;
    hit = { at: Date.now(), inputs };
    replayCache.set(key, hit);
    if (replayCache.size > 200) replayCache.delete(replayCache.keys().next().value!);
  }
  return replayPayload(hit.inputs, tf, until);
}

/** The inputs cut at `until` (exclusive) and the indicators built on just those candles. */
function replayPayload(i: ChartInputs, tf: Timeframe, until: number): ChartPayload | null {
  const d = i.daily;
  const n = d.time.findIndex((t) => t >= until);
  const end = n < 0 ? d.time.length : n;
  if (end < 2) return null;
  const cut = <T,>(a: T[]) => a.slice(0, end);
  const daily: Candles = { time: cut(d.time), open: cut(d.open), high: cut(d.high), low: cut(d.low), close: cut(d.close), volume: cut(d.volume) };
  // Today's rating is not that day's: left out while replaying.
  return { ...buildPayload({ ...i.info, rsRating: null, rsRatings: null }, daily, i.bench, tf), history: i.history };
}

async function chartInputs(exchange: Exchange, symbol: string, full = false, compareWith?: string, client?: SupabaseClient): Promise<ChartInputs | null> {
  const supabase: SupabaseClient = client ?? ((await (await import("@/lib/supabase/server")).createClient()) as unknown as SupabaseClient);
  const cols = "period, days, open, high, low, close, volume";
  const { data: meta } = await supabase.from("chart_meta").select("window_start, benchmark, updated_at").eq("exchange", exchange).maybeSingle();
  const first = meta?.window_start ? periodOf(meta.window_start) : 0;
  let candleQuery = supabase.from("chart_candles").select(cols).eq("exchange", exchange).eq("symbol", symbol).order("period");
  // Usually just the window (older quarters stay stored for the full history).
  if (!full && first) candleQuery = candleQuery.gte("period", first);
  const [{ data: rows, error }, { data: named }, older, { data: rated }] = await Promise.all([
    candleQuery,
    supabase.from("signals").select("name").eq("exchange", exchange).eq("symbol", symbol).limit(1).maybeSingle(),
    full ? olderYears(supabase, exchange, symbol) : Promise.resolve(null),
    supabase.from("rs_daily").select("rs_rating, rs_ratings").eq("exchange", exchange).eq("symbol", symbol).order("day", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (error) throw new Error(error.message);
  if (!rows?.length) return null;
  const from = full || !meta?.window_start ? -Infinity : Math.floor(dayToTime(meta.window_start) / 86_400_000);
  // The history file ends where the stored quarters begin; anything overlapping is dropped.
  const firstDay = (rows as Row[])[0].days[0];
  if (older) alignOlder(older, rows as Row[]);
  const n = older ? older.days.findIndex((d) => d >= firstDay) : 0;
  const cut = n < 0 ? older?.days.length ?? 0 : n;
  const head: Row[] = older
    ? [{ days: older.days.slice(0, cut), open: older.open.slice(0, cut), high: older.high.slice(0, cut), low: older.low.slice(0, cut), close: older.close.slice(0, cut), volume: older.volume.slice(0, cut) }]
    : [];
  const daily = joinRows([...head, ...(rows as Row[])], from);
  if (!daily.close.length) return null; // a stock on its listing day has one candle

  // LuxRS compares against the benchmark the NSE scan used (BSE stocks too).
  let benchmark = meta?.benchmark ?? null;
  if (!benchmark) {
    const { data: nse } = await supabase.from("chart_meta").select("benchmark").eq("exchange", "NSE").maybeSingle();
    benchmark = nse?.benchmark ?? null;
  }
  // The member's own choice of index for LuxRS (Nifty 500 by default), when its prices are stored.
  const wanted = CHART_RS_BENCHMARKS.find((b) => b.symbol === compareWith)?.symbol;
  if (wanted && wanted !== benchmark) {
    const { count } = await supabase.from("chart_candles").select("symbol", { count: "exact", head: true }).eq("exchange", "INDEX").eq("symbol", wanted);
    if (count) benchmark = wanted;
  }
  let bench: { time: number[]; close: number[] } | null = null;
  if (benchmark) {
    // The same for every member and stock: kept in this server's memory until the next scan
    // (keyed by its update time), and only the closes are read. Saves most of a chart view's
    // database traffic.
    const key = `${benchmark}|${meta?.updated_at ?? ""}|${full ? "all" : first}`;
    const hit = benchCache.get(key);
    if (hit && Date.now() - hit.at < BENCH_TTL_MS) bench = hit.bench;
    else {
      let q = supabase.from("chart_candles").select("period, days, close").eq("exchange", "INDEX").eq("symbol", benchmark).order("period");
      if (!full && first) q = q.gte("period", first);
      const [{ data: b }, olderBench] = await Promise.all([q, full ? olderYears(supabase, "INDEX", benchmark) : Promise.resolve(null)]);
      if (b?.length) {
        const bFirst = (b as { days: number[] }[])[0].days[0];
        const parts = [
          ...(olderBench ? [{ days: olderBench.days.filter((d) => d < bFirst), close: olderBench.close.slice(0, olderBench.days.filter((d) => d < bFirst).length) }] : []),
          ...(b as { days: number[]; close: Num[] }[]),
        ];
        // Closes only: the other prices stand in as the close (LuxRS uses just the close).
        bench = joinRows(parts.map((r) => ({ days: r.days, open: r.close, high: r.close, low: r.close, close: r.close, volume: [] })));
        for (const k of benchCache.keys()) if (!k.startsWith(`${benchmark}|${meta?.updated_at ?? ""}|`)) benchCache.delete(k);
        benchCache.set(key, { at: Date.now(), bench });
      }
    }
  }
  let name = (named as { name?: string } | null)?.name ?? null;
  if (!name) {
    const { data: r } = await supabase.from("rs_daily").select("name").eq("exchange", exchange).eq("symbol", symbol).limit(1).maybeSingle();
    name = (r as { name?: string } | null)?.name ?? null;
  }
  // Older years exist when the stock's candles reach back to the window's first quarter.
  const reachesStart = first > 0 && (rows as { period: number }[])[0].period <= first;
  const rating = rated as { rs_rating?: number | null; rs_ratings?: (number | null)[] | null } | null;
  return { info: { exchange, symbol, name, updatedAt: meta?.updated_at ?? null, benchmark, rsRating: rating?.rs_rating ?? null, rsRatings: rating?.rs_ratings ?? null }, daily, bench, history: full ? "all" : reachesStart ? "more" : "all" };
}

// ── Demo mode ────────────────────────────────────────────────────────────────

/** Demo: real candles from the test fixtures where there are some, otherwise a made-up series. */
export function demoChart(exchange: Exchange, symbol: string, tf: Timeframe, full = false, until?: number): ChartPayload {
  const file = path.join(process.cwd(), "tests", "fixtures", "charts", `${symbol}.json`);
  type Fixture = {
    candles: { date: string[]; open: number[]; high: number[]; low: number[]; close: number[]; volume: number[] };
    benchmark?: { symbol: string; date: string[]; close: (number | null)[] };
  };
  let daily: Candles;
  let bench: { time: number[]; close: number[] } | null = null;
  let benchmark: string | null = "^CRSLDX";
  if (existsSync(file)) {
    const f = JSON.parse(readFileSync(file, "utf8")) as Fixture;
    daily = { ...f.candles, time: f.candles.date.map(dayToTime) };
    if (f.benchmark) {
      bench = { time: f.benchmark.date.map(dayToTime), close: f.benchmark.close.map((v) => v ?? NaN) };
      benchmark = f.benchmark.symbol;
    }
  } else {
    ({ daily, bench } = madeUp(symbol));
  }
  if (full) ({ daily, bench } = withOlder(symbol, daily, bench));
  if (until !== undefined) {
    const n = daily.time.findIndex((t) => t >= until);
    const end = Math.max(2, n < 0 ? daily.time.length : n);
    const cut = <T,>(a: T[]) => a.slice(0, end);
    daily = { time: cut(daily.time), open: cut(daily.open), high: cut(daily.high), low: cut(daily.low), close: cut(daily.close), volume: cut(daily.volume) };
  }
  const last = new Date(daily.time[daily.time.length - 1]);
  const payload = buildPayload(
    { exchange, symbol, name: `${symbol} (sample)`, updatedAt: new Date(last.getTime() + 14 * 3_600_000).toISOString(), benchmark, ...(until === undefined ? { rsRating: 93, rsRatings: [88, 95, 96, 94, 93] } : {}) },
    daily,
    bench,
    tf,
  );
  return { ...payload, history: full ? "all" : "more" };
}

/** Demo: two made-up years before the sample's first candle, joined on its first price. */
function withOlder(symbol: string, daily: Candles, bench: { time: number[]; close: number[] } | null) {
  const { daily: m, bench: mb } = madeUp(`${symbol}-older`);
  const startT = daily.time[0];
  const take = m.time.map((_, i) => i).slice(-500);
  const k = daily.open[0] / m.close[take[take.length - 1]];
  const shift = startT - 86_400_000 - m.time[take[take.length - 1]];
  const pick = (a: number[], scale = k) => take.map((i) => a[i] * scale);
  const older: Candles = { time: take.map((i) => m.time[i] + shift), open: pick(m.open), high: pick(m.high), low: pick(m.low), close: pick(m.close), volume: pick(m.volume, 1) };
  // Weekends after the shift are fine for a sample.
  const joined: Candles = {
    time: [...older.time, ...daily.time], open: [...older.open, ...daily.open], high: [...older.high, ...daily.high],
    low: [...older.low, ...daily.low], close: [...older.close, ...daily.close], volume: [...older.volume, ...daily.volume],
  };
  let b = bench;
  if (bench && bench.time.length) {
    const kb = bench.close[0] / mb.close[take[take.length - 1]];
    b = { time: [...take.map((i) => mb.time[i] + shift), ...bench.time], close: [...take.map((i) => mb.close[i] * kb), ...bench.close] };
  }
  return { daily: joined, bench: b };
}

/** A repeatable random walk (seeded by the symbol), about three years of weekdays. */
function madeUp(symbol: string) {
  let seed = [...symbol].reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const daily: Candles = { time: [], open: [], high: [], low: [], close: [], volume: [] };
  const bench = { time: [] as number[], close: [] as number[] };
  let px = 100 + rand() * 900;
  let idx = 20000;
  const end = Date.UTC(2026, 10, 20);
  for (let t = end - 3 * 365 * 86_400_000; t <= end; t += 86_400_000) {
    const dow = new Date(t).getUTCDay();
    if (dow === 0 || dow === 6) continue;
    const open = px * (1 + (rand() - 0.5) * 0.01);
    px = Math.max(5, px * (1 + (rand() - 0.48) * 0.04));
    idx *= 1 + (rand() - 0.49) * 0.012;
    daily.time.push(t);
    daily.open.push(open);
    daily.close.push(px);
    daily.high.push(Math.max(open, px) * (1 + rand() * 0.015));
    daily.low.push(Math.min(open, px) * (1 - rand() * 0.015));
    daily.volume.push(Math.round(50_000 + rand() * 200_000 * (rand() > 0.95 ? 4 : 1)));
    bench.time.push(t);
    bench.close.push(idx);
  }
  return { daily, bench };
}

/** The admin's default chart colours (settings: chart_style_defaults), or none. */
export async function loadChartDefaultStyles(): Promise<unknown> {
  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { data } = await supabase.from("settings").select("value").eq("key", "chart_style_defaults").maybeSingle();
  return (data as { value?: unknown } | null)?.value ?? null;
}

/** The member's chart settings saved on their account (null before supabase/chart-settings.sql, or none yet). */
export async function loadChartSettings(): Promise<Record<string, string> | null> {
  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { data, error } = await supabase.from("chart_settings").select("settings").maybeSingle();
  if (error || !data) return null;
  const v = (data as { settings?: unknown }).settings;
  return v && typeof v === "object" ? (v as Record<string, string>) : null;
}

/** From this day (IST) members start with the calmer chart; anyone who joined before keeps the one they know. */
const CALMER_SINCE = Date.parse("2026-12-26T00:00:00+05:30");

/**
 * Whether to start this member with the calmer chart. Only asked when no indicators are saved on the
 * account; if the answer can't be had, they get the chart as it always was.
 */
export async function startsCalmer(saved: Record<string, string> | null): Promise<boolean> {
  if (saved?.lb_chart_prefs) return false;
  try {
    const { createClient } = await import("@/lib/supabase/server");
    const supabase = await createClient();
    const { data: claims } = await supabase.auth.getClaims();
    const id = claims?.claims?.sub;
    if (!id) return false;
    const { data } = await supabase.from("profiles").select("created_at").eq("id", id).maybeSingle();
    const joined = Date.parse((data as { created_at?: string } | null)?.created_at ?? "");
    return joined >= CALMER_SINCE;
  } catch {
    return false;
  }
}

/**
 * A Big movers card: the small chart as it stood around its takeoff `day`, showing `after` candles past it. The
 * Super Channel is the one fitted on the takeoff day itself, so its shape doesn't bend towards what came later.
 * The caller has checked access.
 */
export async function loadMoverMini(exchange: Exchange, symbol: string, day: string): Promise<import("./mini").MiniChart | null> {
  // Built once per scan and shared, like the other small charts.
  const scan = isDemo ? null : await scanStamp(exchange);
  if (scan) {
    try {
      return await cachedMover(exchange, symbol, day, scan);
    } catch (e) {
      console.error("chart cache:", e);
    }
  }
  return buildMover(exchange, symbol, day);
}

const cachedMover = unstable_cache(
  async (exchange: Exchange, symbol: string, day: string, _scan: string) => buildMover(exchange, symbol, day, await cacheClient()),
  ["chart-mover-v1"],
  { revalidate: 86_400 },
);

async function buildMover(exchange: Exchange, symbol: string, day: string, client?: SupabaseClient, after = 30): Promise<import("./mini").MiniChart | null> {
  const i = isDemo ? null : await chartInputs(exchange, symbol, false, undefined, client);
  if (!isDemo && !i) return null;
  const whole = i ? i.daily.time : demoChart(exchange, symbol, "D").candles.time;
  const next = whole.findIndex((t) => t >= dayToTime(day) + 86_400_000);
  const at = (next < 0 ? whole.length : next) - 1;
  if (at < 1) return null;
  const through = (n: number) => whole[n + 1] ?? whole[n] + 86_400_000;
  const upTo = (n: number) => {
    if (!i) return demoChart(exchange, symbol, "D", false, through(n));
    const cut = <T,>(a: T[]) => a.slice(0, n + 1);
    const d = i.daily;
    return miniFrom(exchange, i.info.symbol, { time: cut(d.time), open: cut(d.open), high: cut(d.high), low: cut(d.low), close: cut(d.close), volume: cut(d.volume) }, "D", i.bench);
  };
  const end = Math.min(whole.length - 1, at + after);
  const shown = toMini(upTo(end), 60 + (end - at));
  const then = toMini(upTo(at), 60);
  const gap = Array<null>(end - at).fill(null);
  return { ...shown, ...(then.sh && then.sl ? { sh: [...then.sh, ...gap], sl: [...then.sl, ...gap] } : { sh: undefined, sl: undefined }) };
}
