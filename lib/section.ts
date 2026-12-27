import { useSyncExternalStore } from "react";

/** The site's main places. Stocks holds the five lists (and, on computers, the watch list page). */
export type Section = "today" | "stocks" | "themes";

// What the start page tells the menu in the top bar: where it is, and how to move without loading a page.
export type OnPage = {
  section: Section;
  go: (to: Section) => void;
  showThemes: boolean;
  /** The chart button's stock when no chart has been opened on this device yet. */
  exchange: string;
  symbol: string | null;
};

let now: OnPage | null = null;
const listeners = new Set<() => void>();
export function setOnPage(next: OnPage | null) {
  now = next;
  listeners.forEach((f) => f());
}
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};
/** Null on every page but the start page. */
export const useOnPage = () => useSyncExternalStore(subscribe, () => now, () => null);

/** The lists under Stocks, in order. */
export const STOCK_LISTS = ["dot", "breakout", "rt", "rs", "scan"] as const;
export type StockList = (typeof STOCK_LISTS)[number];
export const isStockList = (t: unknown): t is StockList => STOCK_LISTS.includes(t as StockList);

/** The list last open (Breakout the first time). */
export function lastList(): StockList {
  try {
    const t = window.localStorage.getItem("lb_setup_tab");
    if (isStockList(t)) return t;
  } catch {
    // private mode
  }
  return "breakout";
}

/** Asks the Themes page to open on its Setups drawer (Today's "See all"). */
export const themesOpensWith = { setups: false };
/** Asks Today to open on what is behind the market's verdict (the Themes page's line about it). */
export const todayOpensWith = { market: false };
/** Asks the results and IPOs page to open on one of its two lists, or on one IPO. */
export const calendarOpensWith: { part: "results" | "ipos"; ipo: string | null } = { part: "results", ipo: null };
