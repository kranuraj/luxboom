// The chart's stock search: the screener's lists (GD, GD Breakout, RT, RS) and every ranked stock,
// read with the member's own session (the database decides what they may see), plus the stocks
// they opened recently (this device).
import { loadFeed, sharedMe } from "@/lib/client-data";
import { shortDate } from "@/lib/dates";
import { fetchRetests } from "@/lib/retest";
import { DEFAULT_RS_FILTERS } from "@/lib/rs";
import { fetchRs } from "@/lib/rs-query";
import type { Exchange } from "@/lib/types";

/** `price`: latest price; `pct`: the day's change in % (from the RS list, when the stock is ranked). */
export type SearchItem = { exchange: string; symbol: string; name: string; tag?: string; price?: number; pct?: number };
export type SearchTab = "all" | "gd" | "gdb" | "rt" | "rs";
export type SearchLists = Record<SearchTab, SearchItem[]>;

export const SEARCH_TABS: { id: SearchTab; label: string }[] = [
  { id: "all", label: "All" },
  { id: "gd", label: "Green Dot" },
  { id: "gdb", label: "Breakout" },
  { id: "rt", label: "Retest" },
  { id: "rs", label: "Strength" },
];

/** The tab matching a remembered list's name ("GD Breakout" → gdb), by its short name or the one on the Stocks page. */
export function tabForList(name: string | null | undefined): SearchTab {
  const n = (name ?? "").trim().toLowerCase();
  if (n === "gd breakout" || n === "breakout") return "gdb";
  if (n === "gd" || n === "green dot") return "gd";
  if (n === "rt" || n === "retest") return "rt";
  if (n === "rs" || n === "strength") return "rs";
  return "all";
}

const cache = new Map<string, { at: number; lists: Promise<SearchLists> }>();
const FRESH_MS = 5 * 60 * 1000;
/** Older lists still open the search at once, and are refreshed behind it for next time. */
const KEEP_MS = 60 * 60 * 1000;

function fetchLists(demo: boolean, exchange: Exchange): Promise<SearchLists> {
  const lists = build(demo, exchange);
  const entry = { at: Date.now(), lists };
  cache.set(exchange, entry);
  lists.catch(() => cache.get(exchange) === entry && cache.delete(exchange));
  return lists;
}

/** One pass over the lists, fresh for five minutes; the chart page loads them ahead (preloadSearchLists). */
export function loadSearchLists(demo: boolean, exchange: Exchange): Promise<SearchLists> {
  const hit = cache.get(exchange);
  const age = hit ? Date.now() - hit.at : Infinity;
  if (hit && age < FRESH_MS) return hit.lists;
  if (hit && age < KEEP_MS) {
    const old = hit.lists;
    old.then(() => fetchLists(demo, exchange), () => undefined);
    return old;
  }
  return fetchLists(demo, exchange);
}

/** Load the search's lists while the member looks at the chart, so the search opens with them. */
export function preloadSearchLists(demo: boolean, exchange: Exchange) {
  const hit = cache.get(exchange);
  if (hit && Date.now() - hit.at < FRESH_MS) return;
  fetchLists(demo, exchange).catch(() => undefined);
}

/** The lists if already here (no waiting), for the search's first paint. */
const ready = new Map<string, SearchLists>();
export function readyLists(exchange: Exchange): SearchLists | null {
  return ready.get(exchange) ?? null;
}

async function build(demo: boolean, exchange: Exchange): Promise<SearchLists> {
  const me = await sharedMe(demo).catch(() => null);
  const lookback = me?.lookbackDays ?? 90;
  const [feed, rt, rs, everyone, young] = await Promise.allSettled([
    loadFeed(demo, exchange, lookback),
    fetchRetests(exchange, "D", demo),
    fetchRs(exchange, DEFAULT_RS_FILTERS, demo),
    // Every ranked stock (no filter): the names for free search.
    fetchRs(exchange, { ...DEFAULT_RS_FILTERS, flags: [] }, demo),
    newListings(exchange, demo),
  ]);
  const signals = feed.status === "fulfilled" ? [...feed.value.rows].sort((a, b) => b.date.localeCompare(a.date)) : [];
  const gd = uniq(signals.filter((r) => r.type === "dot").map((r) => ({ exchange: r.exchange, symbol: r.symbol, name: r.name, tag: `GD ${shortDate(r.date)}` })));
  const gdb = uniq(
    signals.filter((r) => r.type === "breakout").map((r) => ({ exchange: r.exchange, symbol: r.symbol, name: r.name, tag: `Breakout ${shortDate(r.date)}` })),
  );
  const rtRows = rt.status === "fulfilled" ? rt.value : [];
  const rtItems = uniq(
    rtRows.map((r) => ({ exchange, symbol: r.symbol, name: r.name, tag: r.status === "bounced" ? "Bounced" : `Retest ${r.touchDate ? shortDate(r.touchDate) : ""}`.trim() })),
  );
  const ts = (v: number | null) => (v === null ? "" : `TS ${v > 0 ? "+" : ""}${Math.round(v)}`);
  const rsItems = uniq((rs.status === "fulfilled" ? rs.value.rows : []).map((r) => ({ exchange: r.exchange, symbol: r.symbol, name: r.name, tag: ts(r.ts) })));
  const all = uniq([
    ...gdb,
    ...gd,
    ...rtItems,
    ...rsItems,
    ...(everyone.status === "fulfilled" ? everyone.value.rows : []).map((r) => ({ exchange: r.exchange, symbol: r.symbol, name: r.name })),
    ...(young.status === "fulfilled" ? young.value : []),
  ]);
  // Latest price and the day's change for every ranked stock, shown on the right of each row.
  const quotes = new Map<string, { price: number; pct: number | undefined }>();
  for (const r of everyone.status === "fulfilled" ? everyone.value.rows : []) {
    const price = r.ltp ?? r.close;
    if (price != null) quotes.set(`${r.exchange}:${r.symbol}`, { price, pct: r.dayChange ?? undefined });
  }
  const priced = (items: SearchItem[]) => items.map((i) => ({ ...i, ...quotes.get(`${i.exchange}:${i.symbol}`) }));
  const out: SearchLists = { all: priced(all), gd: priced(gd), gdb: priced(gdb), rt: priced(rtItems), rs: priced(rsItems) };
  ready.set(exchange, out);
  return out;
}

/** Stocks too new for the scan (no signals or ratings yet), from the scan's file beside the chart history. */
async function newListings(exchange: Exchange, demo: boolean): Promise<SearchItem[]> {
  if (demo || exchange !== "NSE") return [];
  const { createClient } = await import("@/lib/supabase/client");
  const { data, error } = await createClient().storage.from("chart-history").download(`${exchange}/_new.json`);
  if (error || !data) return [];
  return newListingItems(exchange, JSON.parse(await data.text()));
}

/** The file's rows, [[symbol, name, price, change % or null], …], as search results. */
export function newListingItems(exchange: Exchange, rows: [string, string, number, number | null][]): SearchItem[] {
  return rows.map(([symbol, name, price, pct]) => ({ exchange, symbol, name, tag: "New listing", price, pct: pct ?? undefined }));
}

function uniq(items: SearchItem[]): SearchItem[] {
  const seen = new Set<string>();
  return items.filter((i) => {
    const k = `${i.exchange}:${i.symbol}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Whether two words differ by one letter at most (wrong, missing, extra, or two swapped). */
function nearly(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i += 1;
  const x = a.slice(i), y = b.slice(i);
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}

/**
 * Best matches first: the exact ticker, tickers starting with the text, company names with a word
 * starting with it, then anything containing it, then names with every word typed in any order
 * ("bank hdfc"). Only when nothing matches: tickers and names one letter away ("relaince").
 */
export function searchItems(items: SearchItem[], query: string, limit = 80): SearchItem[] {
  const q = query.trim().toUpperCase().replace(/\s+/g, " ");
  if (!q) return items.slice(0, limit);
  const words = q.split(" ");
  const joined = words.join("");
  const scored: [number, SearchItem][] = [];
  for (const i of items) {
    const sym = i.symbol.toUpperCase();
    const name = i.name.toUpperCase();
    let s = -1;
    if (sym === q) s = 0;
    else if (sym.startsWith(joined)) s = 1;
    else if (name.startsWith(q) || name.includes(` ${q}`)) s = 2;
    else if (sym.includes(joined)) s = 3;
    else if (name.includes(q)) s = 4;
    else if (words.length > 1 && words.every((w) => sym.includes(w) || name.startsWith(w) || name.includes(` ${w}`))) s = 5;
    if (s >= 0) scored.push([s, i]);
  }
  if (!scored.length && words.length === 1 && q.length >= 4) {
    for (const i of items) {
      const near = [i.symbol, ...i.name.split(/[^A-Za-z0-9&]+/)].some((w) => {
        const u = w.toUpperCase();
        return u.length >= 4 && (nearly(q, u) || nearly(q, u.slice(0, q.length)));
      });
      if (near) scored.push([6, i]);
    }
  }
  scored.sort((a, b) => a[0] - b[0] || a[1].symbol.length - b[1].symbol.length || a[1].symbol.localeCompare(b[1].symbol));
  return scored.slice(0, limit).map(([, i]) => i);
}

// ── Recently viewed (this device) ──
const RECENT_KEY = "lb_recent_stocks";
export function readRecent(): SearchItem[] {
  try {
    const v = JSON.parse(window.localStorage.getItem(RECENT_KEY) ?? "[]") as SearchItem[];
    return Array.isArray(v) ? v.filter((i) => i && typeof i.symbol === "string" && typeof i.exchange === "string").slice(0, 10) : [];
  } catch {
    return [];
  }
}
export function addRecent(item: SearchItem) {
  try {
    const rest = readRecent().filter((i) => !(i.exchange === item.exchange && i.symbol === item.symbol));
    window.localStorage.setItem(RECENT_KEY, JSON.stringify([{ exchange: item.exchange, symbol: item.symbol, name: item.name }, ...rest].slice(0, 10)));
  } catch {
    // private mode: no recent stocks
  }
}
