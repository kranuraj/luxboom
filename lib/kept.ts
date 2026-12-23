"use client";

import { useEffect, useState } from "react";

// What a member set on a list (filters, sort, search) stays while they move around: another tab of the
// screener, a chart, another page, a reload. Held in memory and in this browser tab; the shared ones
// also reach a chart opened in a new tab, whose Back shows the list as it was. After 12 hours without a
// visit the lists start fresh.
const TTL_MS = 12 * 60 * 60 * 1000;
const PREFIX = "lb_kept_";
const memory = new Map<string, unknown>();

type Options<T> = {
  /** False: this browser tab only (search text, how far a list was opened). */
  share?: boolean;
  /** Anything saved that fails this is ignored (an older version of the site may have saved it). */
  ok?: (v: T) => boolean;
};

export function readKept<T>(key: string, { share = true, ok }: Options<T> = {}): T | undefined {
  if (typeof window === "undefined") return undefined;
  if (memory.has(key)) return memory.get(key) as T;
  const stores = share ? (["sessionStorage", "localStorage"] as const) : (["sessionStorage"] as const);
  for (const s of stores) {
    try {
      const saved = JSON.parse(window[s].getItem(PREFIX + key) ?? "null") as { v: T; at: number } | null;
      if (saved && Date.now() - saved.at < TTL_MS && (!ok || ok(saved.v))) return saved.v;
    } catch {
      // private mode, or not ours: as if nothing was kept
    }
  }
  return undefined;
}

export function writeKept<T>(key: string, v: T, { share = true }: Options<T> = {}) {
  memory.set(key, v);
  try {
    const saved = JSON.stringify({ v, at: Date.now() });
    window.sessionStorage.setItem(PREFIX + key, saved);
    if (share) window.localStorage.setItem(PREFIX + key, saved);
  } catch {
    // private mode: kept until the page is reloaded
  }
}

/** useState that remembers. Only for parts drawn in the browser (the server can't know what was kept). */
export function useKept<T>(key: string, initial: T, options: Options<T> = {}) {
  const [value, setValue] = useState<T>(() => {
    const ok = (v: T) => (initial === null || (typeof v === typeof initial && Array.isArray(v) === Array.isArray(initial))) && (!options.ok || options.ok(v));
    return readKept<T>(key, { ...options, ok }) ?? initial;
  });
  const share = options.share;
  useEffect(() => writeKept(key, value, { share }), [key, value, share]);
  return [value, setValue] as const;
}

const HERE = { share: false };
/** A tab's search text. On phones the search box is folded away: opened when there is text to show, so
 *  nothing stays filtered out of sight. */
export function useKeptSearch(key: string) {
  const [query, setQuery] = useKept(key, "", HERE);
  useEffect(() => {
    if (query) document.documentElement.classList.add("search-open");
    // Only as the tab opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return [query, setQuery] as const;
}

/** Where "Back to the screener" leads: the tab last open, with its exchange and timeframe. */
export function screenerHref(tab?: string | null, extra?: string): string {
  let t = tab ?? null;
  let rest = "";
  try {
    if (tab === undefined) t = window.localStorage.getItem("lb_screener_tab");
    const r = window.localStorage.getItem("lb_screener_rest") ?? "";
    if (/^(ex=BSE)?(&?tf=w)?$/.test(r)) rest = r;
  } catch {
    // private mode: the first tab
  }
  const parts = [t && /^[a-z]{2,12}$/.test(t) && t !== "breakout" ? `tab=${t}` : "", rest, extra ?? ""].filter(Boolean);
  return parts.length ? `/?${parts.join("&")}` : "/";
}
export function saveScreenerRest(exchange: string, weekly: boolean) {
  try {
    window.localStorage.setItem("lb_screener_rest", [exchange === "BSE" ? "ex=BSE" : "", weekly ? "tf=w" : ""].filter(Boolean).join("&"));
  } catch {
    // private mode: Back opens NSE, daily
  }
}
