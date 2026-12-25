"use client";

import "./stock-search.css";
import { PanelIcon } from "./SidePanel";
import { activeList, useWatchlists } from "@/lib/watchlist";
import { hasLogo, StockLogo } from "@/components/StockLogo";
import { Clock3, Search, X } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { loadSearchLists, readRecent, readyLists, SEARCH_TABS, searchItems, type SearchItem, type SearchLists, type SearchTab } from "@/lib/chart/search-data";
import type { Exchange } from "@/lib/types";

type Props = {
  demo: boolean;
  exchange: Exchange;
  /** The stock on screen (highlighted). */
  symbol: string;
  /** The tab the chart was opened from. */
  startTab: SearchTab;
  /** Resolves when the chart has opened, or couldn't be (the search then stays, to try another). */
  onPick: (item: SearchItem, from: { tab: SearchTab; label: string; items: SearchItem[] } | null) => Promise<void>;
  /** A listed ticker typed in full: its chart can start loading before it's picked. */
  onPeek: (symbol: string) => void;
  onClose: () => void;
};

const SYMBOL_RE = /^[A-Z0-9&._-]{1,40}$/;

/** "+1.95 +8.16%": the day's move in rupees and in %, worked back from the price and the %. */
function fmtChange(price: number, pct: number): string {
  const prev = price / (1 + pct / 100);
  const abs = price - prev;
  const sign = (v: number) => (v > 0 ? "+" : v < 0 ? "−" : "");
  return `${sign(abs)}${Math.abs(abs).toFixed(2)} ${sign(pct)}${Math.abs(pct).toFixed(2)}%`;
}

/** The stock's logo, or a letter in a soft colour per stock when there's none. */
function Avatar({ symbol }: { symbol: string }) {
  if (hasLogo(symbol)) return <StockLogo symbol={symbol} size={40} />;
  let h = 0;
  for (const ch of symbol) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return (
    <span className="ss-avatar" style={{ background: `hsl(${h} 70% 92%)`, color: `hsl(${h} 55% 32%)` }} aria-hidden="true">
      {symbol.slice(0, 1)}
    </span>
  );
}

/**
 * The stock search, in the manner of TradingView's symbol search: a big search field, tabs for the
 * screener's lists (the one the chart came from is selected), and stocks with their company names.
 * With nothing typed, "All" suggests recently viewed stocks and today's breakouts.
 */
export function StockSearch({ demo, exchange, symbol, startTab, onPick, onPeek, onClose }: Props) {
  const [q, setQ] = useState("");
  // "watch": the member's watch list, first among the tabs as on TradingView's app.
  const [tab, setTab] = useState<SearchTab | "watch">(startTab);
  const ws = useWatchlists(demo);
  const watchList = activeList(ws);
  // Already loaded by the chart page: the stocks show in the first frame.
  const [lists, setLists] = useState<SearchLists | null>(() => readyLists(exchange));
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState(0);
  /** The stock being opened ("NSE:TCS"): its row shows a spinner until the chart is here. */
  const [opening, setOpening] = useState<string | null>(null);
  /** Enter pressed before the lists arrived: opens the best match as soon as they do. */
  const enterWaits = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // The chosen list's tab is in view (narrow phones show only the first few).
  const tabsRef = useRef<HTMLDivElement>(null);
  const counted = lists !== null;
  useLayoutEffect(() => {
    const T = tabsRef.current;
    const el = T?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (T && el) T.scrollLeft = el.offsetLeft - T.offsetLeft - (T.clientWidth - el.offsetWidth) / 2;
  }, [tab, counted]);
  const recent = useMemo(() => readRecent().filter((i) => i.exchange === exchange), [exchange]);

  useEffect(() => {
    input.current?.focus();
    let live = true;
    loadSearchLists(demo, exchange).then(
      (l) => live && setLists(l),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [demo, exchange]);

  const query = q.trim().toUpperCase();
  // Sections to show: suggestions on an empty "All", otherwise one list of matches.
  const sections = useMemo((): { title: string | null; items: SearchItem[] }[] => {
    const named = (i: { exchange: string; symbol: string }): SearchItem => lists?.all.find((a) => a.symbol === i.symbol && a.exchange === i.exchange) ?? { exchange: i.exchange, symbol: i.symbol, name: "" };
    const source = tab === "watch" ? (watchList?.items ?? []).map(named) : lists ? lists[tab] : [];
    if (tab === "all" && !query) {
      const out: { title: string | null; items: SearchItem[] }[] = [];
      if (recent.length) out.push({ title: "Recently viewed", items: recent.map((r) => lists?.all.find((a) => a.symbol === r.symbol) ?? r) });
      if (lists?.gdb.length) out.push({ title: "Latest GD Breakouts", items: lists.gdb.slice(0, 8) });
      if (lists?.gd.length) out.push({ title: "Latest Green Dots", items: lists.gd.slice(0, 8) });
      return out;
    }
    const found = searchItems(source, query, query ? 60 : 500);
    if (!query) return [{ title: null, items: found }];
    // Typing always looks through every stock: the open list's matches first, then the rest. The exact
    // ticker comes before everything, whichever list it is in.
    const inList = new Set(found.map((i) => i.symbol));
    const rest = tab === "all" || !lists ? [] : searchItems(lists.all, query, 60).filter((i) => !inList.has(i.symbol));
    const label = tab === "watch" ? (watchList?.name ?? "Watchlist") : SEARCH_TABS.find((t) => t.id === tab)?.label;
    const out = [
      { title: rest.length ? (label ?? null) : null, items: found },
      { title: tab === "all" ? null : "All stocks", items: rest },
    ].filter((s) => s.items.length);
    if (rest[0]?.symbol === query) out.reverse();
    // A ticker typed in full that isn't in any list can still be opened (never the first choice).
    if (SYMBOL_RE.test(query) && query.length > 1 && !found.some((i) => i.symbol === query) && !rest.some((i) => i.symbol === query)) {
      out.push({ title: "Not in the lists", items: [{ exchange, symbol: query, name: "Try this symbol" }] });
    }
    return out;
  }, [lists, tab, query, recent, exchange, watchList]);
  const flat = sections.flatMap((s) => s.items);

  useEffect(() => setActive(0), [tab, query]);
  // Keep the highlighted row in view by scrolling the list only (scrollIntoView would also nudge the
  // panel itself and hide the tabs).
  useEffect(() => {
    const L = listRef.current;
    const el = L?.querySelector<HTMLElement>(`[data-i="${active}"]`);
    if (!L || !el) return;
    const top = el.offsetTop - L.offsetTop;
    if (top < L.scrollTop) L.scrollTop = top - 8;
    else if (top + el.offsetHeight > L.scrollTop + L.clientHeight) L.scrollTop = top + el.offsetHeight - L.clientHeight + 8;
  }, [active]);

  // The phone keyboard covers the bottom of the page: the search keeps to what's left above it, so the
  // last results can be reached.
  const back = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const fit = () => {
      const el = back.current;
      if (!el || vv.scale > 1.01) return; // zoomed in with two fingers: leave it
      el.style.top = `${Math.max(0, vv.offsetTop)}px`;
      el.style.bottom = `${Math.max(0, window.innerHeight - vv.height - vv.offsetTop)}px`;
    };
    fit();
    vv.addEventListener("resize", fit);
    vv.addEventListener("scroll", fit);
    return () => {
      vv.removeEventListener("resize", fit);
      vv.removeEventListener("scroll", fit);
    };
  }, []);

  // A listed ticker typed in full: start on its chart now.
  const exact = query.length > 1 && lists?.all.some((i) => i.symbol === query) ? query : null;
  const peek = useRef(onPeek);
  peek.current = onPeek;
  useEffect(() => {
    if (!exact) return;
    const t = window.setTimeout(() => peek.current(exact), 250);
    return () => window.clearTimeout(t);
  }, [exact]);

  const pick = (item: SearchItem) => {
    const key = `${item.exchange}:${item.symbol}`;
    if (opening === key) return;
    setOpening(key);
    const items = tab === "watch" ? (watchList?.items ?? []).map((i) => ({ exchange: i.exchange, symbol: i.symbol, name: "" })) : lists ? lists[tab] : [];
    const label = tab === "watch" ? (watchList?.name ?? "Watchlist") : (SEARCH_TABS.find((t) => t.id === tab)?.label ?? "All");
    onPick(item, tab !== "all" && items.some((i) => i.symbol === item.symbol) ? { tab: tab === "watch" ? "all" : tab, label, items } : null).finally(() => setOpening((o) => (o === key ? null : o)));
  };
  // Enter was pressed while the lists were still loading.
  const pickRef = useRef(pick);
  pickRef.current = pick;
  const first = flat[0];
  useEffect(() => {
    if (!enterWaits.current || !(lists || failed)) return;
    enterWaits.current = false;
    if (first) pickRef.current(first);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the lists arrive
  }, [lists, failed]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(flat.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (!lists && !failed) enterWaits.current = Boolean(query);
      else if (flat[active]) pick(flat[active]);
    }
  };

  let n = -1;
  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- Escape closes it; a click on the backdrop is a mouse shortcut
    <div ref={back} className="ss-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()} onKeyDown={onKey}>
      <div className="ss" role="dialog" aria-modal="true" aria-label="Search stocks">
        <div className="ss-top">
        <div className="ss-bar">
          <Search size={20} strokeWidth={1.8} aria-hidden="true" />
          <input
            ref={input}
            value={q}
            onChange={(e) => {
              enterWaits.current = false;
              setQ(e.target.value);
            }}
            placeholder="Symbol or company name"
            aria-label="Search stocks"
            maxLength={60}
            spellCheck={false}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            inputMode="search"
            enterKeyHint="go"
          />
          {q && (
            <button type="button" className="ss-clear" onClick={() => (setQ(""), input.current?.focus())}>
              Clear
            </button>
          )}
        </div>
        <button type="button" className="ss-close" aria-label="Close search" onClick={onClose}>
          <X size={20} strokeWidth={1.8} aria-hidden="true" />
        </button>
        </div>
        <div className="ss-tabs" ref={tabsRef} role="tablist" aria-label="Lists">
          <button type="button" role="tab" aria-selected={tab === "watch"} onClick={() => setTab("watch")}>
            <PanelIcon id="watch" size={15} />
            Watchlist
            <span className="ss-count">{watchList?.items.length ?? 0}</span>
          </button>
          {SEARCH_TABS.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}>
              {t.id !== "all" && <PanelIcon id={t.id} size={15} />}
              {t.label}
              {lists && t.id !== "all" && <span className="ss-count">{lists[t.id].length}</span>}
            </button>
          ))}
        </div>
        {/* A finger scrolling the results puts the keyboard away, as phone apps do. */}
        <div className="ss-list" ref={listRef} role="listbox" aria-label="Stocks" onTouchMove={() => document.activeElement === input.current && input.current?.blur()}>
          {!lists && !failed && !(tab === "all" && !query && flat.length > 0) && (
            <div className="ss-loading" aria-busy="true">
              {Array.from({ length: 6 }, (_, k) => (
                <div key={k} className="ss-skel" />
              ))}
            </div>
          )}
          {failed && <p className="ss-empty">Couldn&apos;t load the lists. Type a symbol and press Enter to open it.</p>}
          {(lists || failed || (tab === "all" && !query)) &&
            sections.map((sec, si) => (
              <section key={si}>
                {sec.title && (
                  <h3 className="ss-head">
                    {sec.title === "Recently viewed" && <Clock3 size={13} strokeWidth={2} aria-hidden="true" />}
                    {sec.title}
                  </h3>
                )}
                {sec.items.map((i) => {
                  n += 1;
                  const k = n;
                  return (
                    <button
                      key={`${si}:${i.exchange}:${i.symbol}`}
                      type="button"
                      role="option"
                      data-i={k}
                      aria-selected={k === active}
                      aria-current={i.symbol === symbol ? "true" : undefined}
                      className="ss-row"
                      data-chart={`${i.exchange}:${i.symbol}`}
                      onMouseEnter={() => setActive(k)}
                      onClick={() => pick(i)}
                    >
                      <Avatar symbol={i.symbol} />
                      <span className="ss-main">
                        <strong>{i.symbol}</strong>
                        <span className="ss-name">
                          <span className="ss-co">{i.name}</span>
                          {i.tag && <span className="ss-tag">{i.tag}</span>}
                        </span>
                      </span>
                      {opening === `${i.exchange}:${i.symbol}` ? (
                        <span className="ss-opening" role="status" aria-label={`Opening ${i.symbol}`} />
                      ) : typeof i.price === "number" ? (
                        <span className="ss-quote">
                          <span className="ss-price">{i.price.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                          {typeof i.pct === "number" && (
                            <span className={i.pct > 0 ? "ss-chg up" : i.pct < 0 ? "ss-chg down" : "ss-chg"}>
                              {fmtChange(i.price, i.pct)}
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="ss-ex">{i.exchange}</span>
                      )}
                    </button>
                  );
                })}
              </section>
            ))}
          {lists && !flat.length && <p className="ss-empty">{query ? `Nothing matches “${q.trim()}”.` : "No stocks in this list right now."}</p>}
        </div>
      </div>
    </div>
  );
}
