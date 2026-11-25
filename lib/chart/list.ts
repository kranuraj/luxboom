// The list a chart was opened from (GD Breakout, RS, a theme…), so the chart's footer can step
// through it. Kept in localStorage because LuxChart opens in a new tab.

export type ChartListItem = { exchange: string; symbol: string };
export type ChartList = { name: string; items: ChartListItem[]; at: number };

const KEY = "lb_chart_list";
const MAX = 500;
const LINK = /^\/chart\/(NSE|BSE)\/([^/?#]+)/;

/** Reads the stock links around the tapped one (same table or list) and the open tab's name. */
export function rememberListFrom(el: Element | null) {
  if (!el) return;
  try {
    const scope = el.closest("table, ul, ol, [role='dialog'], section") ?? document.body;
    const seen = new Set<string>();
    const items: ChartListItem[] = [];
    for (const a of scope.querySelectorAll<HTMLAnchorElement>("a[href^='/chart/']")) {
      const m = LINK.exec(a.getAttribute("href") ?? "");
      if (!m) continue;
      const symbol = decodeURIComponent(m[2]);
      const key = `${m[1]}:${symbol}`;
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({ exchange: m[1], symbol });
      if (items.length >= MAX) break;
    }
    if (items.length < 2) return;
    // innerText: only the label actually shown (tabs carry a short and a long one).
    const tab = (document.querySelector("[role='tab'][aria-selected='true']") as HTMLElement | null)?.innerText?.trim().split("\n")[0];
    const list: ChartList = { name: (tab || "List").slice(0, 40), items, at: Date.now() };
    window.localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Private mode / full storage: the chart simply shows no list.
  }
}

/** The remembered list, if it holds this stock. */
export function readList(exchange: string, symbol: string): ChartList | null {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as ChartList | null;
    if (!raw || !Array.isArray(raw.items) || typeof raw.name !== "string") return null;
    const items = raw.items
      .filter((i) => i && (i.exchange === "NSE" || i.exchange === "BSE") && typeof i.symbol === "string" && /^[A-Z0-9&._-]{1,40}$/i.test(i.symbol))
      .slice(0, MAX);
    if (!items.some((i) => i.exchange === exchange && i.symbol === symbol)) return null;
    return { name: raw.name.slice(0, 40), items, at: Number(raw.at) || 0 };
  } catch {
    return null;
  }
}

/** Makes a list (e.g. a search tab) the one the chart steps through. */
export function saveList(name: string, items: ChartListItem[]): ChartList | null {
  const list: ChartList = { name: name.slice(0, 40), items: items.slice(0, MAX).map((i) => ({ exchange: i.exchange, symbol: i.symbol })), at: Date.now() };
  if (list.items.length < 2) return null;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // private mode: the list lasts for this page only
  }
  return list;
}
