"use client";

import { WatchStar } from "@/components/WatchStar";

import { chartUrl } from "@/lib/chart/url";
import { pickChart } from "@/components/ChartPicker";
import Link from "next/link";
import { ArrowDown, ArrowUp, ArrowUpDown, ArrowUpRight, Search, Share2 } from "lucide-react";
import { Fragment, type KeyboardEvent, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { publishList, saveList } from "@/lib/chart/list";
import { useSlide } from "@/lib/motion";
import { useRouter } from "next/navigation";
import { EmaOrder } from "@/components/EmaOrder";
import { ActiveFilters, activeFilters, FilterGroup, FilterPanel, FilterRow, FilterToggle, type ListColumn, StockSub, useListColumns } from "@/components/ListTools";
import { ChannelFilter, inZone, type Zone } from "@/components/ChannelFilter";
import { MiniChartGrid, useViewMode, ViewToggle } from "@/components/MiniChartGrid";
import { SiteFooter } from "@/components/SiteFooter";
import { TimeframeSelect } from "@/components/TimeframeSelect";
import { TableLoader } from "@/components/TableLoader";
import { loadFno } from "@/lib/fno";
import { StockFinder } from "@/components/StockFinder";
import { Today } from "@/components/Today";
import { calendarOpensWith, isStockList, lastList, type Section, setOnPage, STOCK_LISTS, type StockList, themesOpensWith } from "@/lib/section";
import { useThemeTags } from "@/components/useThemeTags";
import { DiamondMark } from "@/components/Marks";
import { AdrPill } from "@/components/AdrPill";
import { RsiPill } from "@/components/RsiPill";
import { LtpHead } from "@/components/LtpHead";
import { useLiveOver } from "@/lib/live-prices";
import { quoteOf } from "@/lib/live-shared";
import { ShareDialog, type ShareRequest } from "@/components/ShareDialog";
import { PhoneMenu, type MenuTimes } from "@/components/PhoneMenu";
import { PhoneNav, type PhoneSection } from "@/components/PhoneNav";
import { dropOver, replaceUrl, useBackCloses, wasOpen } from "@/lib/back";
import { lastChartUrl } from "@/lib/chart/last";
import { saveScreenerRest, useKept, useKeptSearch } from "@/lib/kept";
import { BACK_KEY } from "@/components/ChartPicker";
import { addDays, dayLabel, shortDate } from "@/lib/dates";
import { isStacked } from "@/lib/ema";
import { DEFAULT_RS_BENCHMARK } from "@/lib/rs";
import type { Exchange, SignalRow, SignalType, Timeframe, Viewer } from "@/lib/types";
import { useProgressive } from "@/lib/progressive";
import dynamic from "next/dynamic";
import { FlagTag } from "@/components/FlagTag";

// The other tabs load their code only when opened, so the first page carries just the GD tables.
const tabLoading = () => <TableLoader label="Loading" />;
/** Bottom-bar items that open another page. */
const LEAVING: PhoneSection[] = ["chart"];

/**
 * Phones: the Chart tab opens at once. Its code, and the chart it would open, are fetched while the page is
 * idle; the router keeps that chart for five minutes, so the tap itself asks for nothing.
 */
const warmChart = (router: ReturnType<typeof useRouter>, url: string) => {
  if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
  void import("@/components/chart/ChartApp").catch(() => undefined);
  void import("@/components/chart/tools").then((m) => m.loadProOverlays()).catch(() => undefined);
  router.prefetch(url, { kind: "full" } as Parameters<typeof router.prefetch>[1]);
};

/** Phones: the other sections' code, fetched once the page is idle, so a tap doesn't wait for it. */
const warmTabs = () => {
  void import("@/components/Themes").catch(() => undefined);
  void import("@/components/ScanTab").catch(() => undefined);
  void import("@/components/RtScreener").catch(() => undefined);
  void import("@/components/RsScreener").catch(() => undefined);
};
const RtScreener = dynamic(() => import("@/components/RtScreener").then((m) => m.RtScreener), { loading: tabLoading });
const RsScreener = dynamic(() => import("@/components/RsScreener").then((m) => m.RsScreener), { loading: tabLoading });
const Themes = dynamic(() => import("@/components/Themes").then((m) => m.Themes), { loading: tabLoading });
const ScanTab = dynamic(() => import("@/components/ScanTab").then((m) => m.ScanTab), { loading: tabLoading });
const CalendarPage = dynamic(() => import("@/components/ComingUp").then((m) => m.CalendarPage), { loading: tabLoading });
const Gainers = dynamic(() => import("@/components/Gainers").then((m) => m.Gainers), { loading: tabLoading });
const RecentlyListed = dynamic(() => import("@/components/RecentlyListed").then((m) => m.RecentlyListed), { loading: tabLoading });
const Setups = dynamic(() => import("@/components/Setups").then((m) => m.Setups), { loading: tabLoading });
const WatchTab = dynamic(() => import("@/components/WatchTab").then((m) => m.WatchTab), { loading: tabLoading });

type Range = "all" | "session" | "week";
type Tab = "today" | StockList | "themes" | "watch" | "gainers" | "setups" | "calendar" | "listed";

const PAGE = 150;
/** The lists under Stocks: tabs on computers, the switch at the top on phones. */
const LIST_LABEL: Record<StockList, string> = { dot: "Green Dot", breakout: "Breakout", rt: "Retest", rs: "Strength", scan: "Scans" };

/** Phone page titles; the lists share one, and the switch under it names the one open. */
const PAGE_TITLE = { today: "Today", themes: "Themes", watch: "Watch list", gainers: "Top gainers", setups: "Best setups", calendar: "Results and IPOs", listed: "Recently listed" };

const insideToday = (t: Tab) => t === "gainers" || t === "setups" || t === "calendar" || t === "listed";

/** The page named in the address (?tab=dot / themes / rs…), if it's one this person can see; else Today. */
function tabFromUrl(showThemes: boolean, showRs: boolean): Tab {
  if (typeof window === "undefined") return "today";
  const t = new URLSearchParams(window.location.search).get("tab");
  if (t === "themes") return showThemes ? t : "today";
  if (t === "rs") return showRs ? t : "today";
  return t === "watch" || t === "gainers" || t === "setups" || t === "calendar" || t === "listed" || isStockList(t) ? t : "today";
}
// Stocks listed within this many days count as recent IPOs.
const IPO_DAYS = 182;
const price = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** A signal day: Today / Yesterday / "9 Nov". Phones show the date instead of "Yesterday", so the date
 *  columns can stay narrow. */
function Stamp({ ymd, today }: { ymd: string; today: string }) {
  const label = dayLabel(ymd, today);
  if (label !== "Yesterday") return <>{label}</>;
  return (
    <>
      <span className="d-word">Yesterday</span>
      <span className="d-date">{shortDate(ymd)}</span>
    </>
  );
}

/** Move from the GD day's close to the latest close, in %. */
function delta(row: SignalRow) {
  return row.dotClose ? ((row.close - row.dotClose) / row.dotClose) * 100 : null;
}

/** Sortable columns. Rows are sorted within each day, never across days. */
type SortKey = "ema" | "vol" | "delta" | "adr" | "rsi" | "high";
type SortDir = "desc" | "asc";

/** How bullish the EMA order is: how many of the six pairs have the shorter EMA above the longer (6 = stacked). */
function emaScore(order: number[]) {
  let n = 0;
  for (let i = 0; i < order.length; i++) for (let j = i + 1; j < order.length; j++) if (order[i] < order[j]) n++;
  return n;
}

function sortValue(row: SignalRow, key: SortKey): number | null {
  if (key === "ema") return emaScore(row.emaOrder);
  if (key === "vol") return row.rvol;
  if (key === "delta") return delta(row);
  if (key === "adr") return row.adrPct;
  if (key === "rsi") return row.rsi;
  return row.fromHigh52;
}

const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(2)}%`;



/** GD Breakout's columns, in order; GD has them too, less the last three keys below. */
const COLUMNS: ListColumn<ColKey>[] = [
  { key: "gd", label: "GD", hint: "The day of its Green Dot", w: 92, pw: 62, usual: true },
  { key: "breakout", label: "Breakout", hint: "The day it broke out", w: 92, pw: 62 },
  { key: "ltp", label: "LTP", hint: "Last price", w: 100, pw: 74, usual: true, phone: true },
  { key: "ema", label: "EMA order", hint: "10, 20, 50 and 200, highest first; green when stacked", w: 156, pw: 122 },
  { key: "vol", label: "Volume", hint: "Against its usual volume", w: 80, pw: 70, usual: true },
  { key: "delta", label: "Delta", hint: "Move since the Green Dot", w: 80, pw: 60, usual: true, phone: true },
  { key: "adr", label: "ADR %", hint: "Average daily range", w: 80, pw: 70, usual: true },
  { key: "rsi", label: "RSI", hint: "14-period RSI", w: 72, pw: 44, usual: true },
  { key: "high", label: "52W High", hint: "Distance from the 52-week high", w: 96, pw: 76, usual: true },
];
type ColKey = "gd" | "breakout" | "ltp" | SortKey;
/** The GD tab: no breakout yet, and the day headings already say the GD day. */
const GD_COLUMNS = COLUMNS.filter((c) => c.key !== "breakout" && c.key !== "delta").map((c) => (c.key === "gd" ? { ...c, usual: false } : c.key === "rsi" ? { ...c, phone: true } : c));

/** The app opens the chart once per visit, not again on every return to the screener. */
let openedChart = false;

type Props = {
  rows: SignalRow[];
  /** The daily list, for Today, whatever timeframe the lists are on. */
  daily: { rows: SignalRow[]; scannedAt: string | null; loading: boolean };
  /** When these rows were scanned (newer NSE prices are shown over them). */
  scannedAt?: string | null;
  today: string;
  session: string | null;
  lookbackDays: number;
  /** Admins can turn a day's list into a share image. */
  canShare: boolean;
  /** The Themes tab: admins always, members once the admin switches it on. */
  showThemes?: boolean;
  /** The RS tab (LuxRS), on the same terms; and its benchmark's name. */
  showRs?: boolean;
  rsBenchmarkName?: string;
  isAdmin?: boolean;
  demo?: boolean;
  exchange?: string;
  /** The stock list is still loading: tabs and filters show, the table shows a loader. */
  loading?: boolean;
  /** Phones: the top of the Menu page (when the data updates), and who is signed in. */
  menuTimes?: MenuTimes;
  viewer?: Viewer | null;
  /** Daily (default) or weekly candles, shared by the signal and RS tabs. */
  timeframe?: Timeframe;
  onTimeframe?: (tf: Timeframe) => void;
};

export function Screener({
  rows: scanned,
  daily,
  scannedAt = null,
  today,
  session,
  lookbackDays,
  canShare,
  showThemes = false,
  showRs = false,
  rsBenchmarkName = DEFAULT_RS_BENCHMARK.name,
  isAdmin = false,
  demo = false,
  exchange = "NSE",
  loading = false,
  menuTimes,
  viewer = null,
  timeframe = "D",
  onTimeframe,
}: Props) {
  const isWeekly = timeframe === "W";
  const live = useLiveOver(demo, exchange, scannedAt);
  const rows = useMemo(
    () =>
      live
        ? scanned.map((r) => {
            const now = quoteOf(live, r.symbol);
            return now ? { ...r, close: now[0] } : r;
          })
        : scanned,
    [scanned, live],
  );
  const router = useRouter();
  // The app (Android, or added to the home screen) opens on the chart: the latest session's GD Breakout
  // stocks, first one shown, next / previous through the rest. Back returns to the screener.
  useEffect(() => {
    if (loading || !rows.length || openedChart) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("open") !== "chart") return;
    openedChart = true;
    url.searchParams.delete("open");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    const breakouts = rows.filter((r) => r.type === "breakout");
    const latest = breakouts.reduce((d, r) => (r.date > d ? r.date : d), "");
    const items = breakouts.filter((r) => r.date === latest).map((r) => ({ exchange: r.exchange, symbol: r.symbol }));
    if (!items.length) return;
    saveList("GD Breakout", items);
    router.push(chartUrl(items[0].exchange, items[0].symbol));
  }, [loading, rows, router]);
  const LISTS = STOCK_LISTS.filter((t) => t !== "rs" || showRs);
  // Today opens first, unless the address names another tab.
  const [tab, setTab] = useState<Tab>(() => tabFromUrl(showThemes, showRs));
  // The tab just tapped: highlighted (with a loader below) at once, its page drawn a frame later, so a tap
  // never waits for the page.
  const [pick, setPick] = useState<Tab>(tab);
  const pickSeq = useRef(0);
  const tabRow = useRef<HTMLDivElement>(null);
  const setupRow = useRef<HTMLDivElement>(null);
  useSlide(tabRow, "::after");
  useSlide(setupRow);
  useEffect(() => setPick(tab), [tab]);
  const [query, setQuery] = useKeptSearch("gd.query");
  const [view, setView] = useViewMode();
  const [stackedOnly, setStackedOnly] = useKept("gd.stackedOnly", false);
  const [rsi70Only, setRsi70Only] = useKept("gd.rsi70Only", false);
  const [ipoOnly, setIpoOnly] = useKept("gd.ipoOnly", false);
  // FnO: only NSE stocks with futures & options (list loaded when first switched on).
  const [fnoOnly, setFnoOnly] = useKept("gd.fnoOnly", false);
  const [fnoSet, setFnoSet] = useState<Set<string> | null>(null);
  const [fnoError, setFnoError] = useState(false);
  // Read the list each time FnO is switched on (the loader keeps it for 30 minutes).
  useEffect(() => {
    if (!fnoOnly) return;
    loadFno(demo).then(setFnoSet, () => setFnoError(true));
  }, [fnoOnly, demo]);
  const fnoActive = fnoOnly && exchange === "NSE";
  // Theme tags: each NSE stock's strongest theme (by score), when the Themes tab is visible.
  const themes = useThemeTags({ demo, on: showThemes && (tab === "today" || (exchange === "NSE" && (tab === "dot" || tab === "breakout"))), keep: "gd" });
  const [strongOnly, setStrongOnly] = useKept("gd.strongOnly", false);
  const strongActive = strongOnly && themes.ready;
  const { passes: inThemes, strong: strongTheme } = themes;
  const [zone, setZone] = useKept<Zone>("gd.zone", "any");
  const [range, setRange] = useKept<Range>("gd.range", "all");
  // Column sort within each day: none (A–Z), then high to low, then low to high.
  const [sortBy, setSortBy] = useKept<{ key: SortKey; dir: SortDir } | null>("gd.sort", null);
  const cycleSort = (key: SortKey) =>
    setSortBy((cur) => (!cur || cur.key !== key ? { key, dir: "desc" } : cur.dir === "desc" ? { key, dir: "asc" } : null));
  const cols = useListColumns<ColKey>(tab === "dot" ? "dot" : "breakout", tab === "dot" ? GD_COLUMNS : COLUMNS, { sorted: sortBy && !(sortBy.key === "delta" && tab === "dot") ? sortBy.key : null, onHide: () => setSortBy(null) });
  const has = cols.on;
  const [limit, setLimit] = useKept("gd.limit", PAGE, { share: false });
  const [sharing, setSharing] = useState<ShareRequest | null>(null);
  const closeShare = useCallback(() => setSharing(null), []);
  const q = useDeferredValue(query.trim().toUpperCase());

  // On phones the table scrolls sideways; these flags draw the edge shadow and the "more" fade.
  const scroller = useRef<HTMLDivElement>(null);
  // Phones: the filters stay pinned under the top bar, and the table is its own scrolling box below them with
  // its header row pinned inside, so labels and rows move as one (sideways and down).
  const filtersRef = useRef<HTMLDivElement>(null);
  const chipsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const filters = filtersRef.current;
    const chips = chipsRef.current;
    if (!filters || !chips) return;
    const place = () => {
      // Pin with the search box scrolled away: only the chips row and the labels stay in view.
      // Below the pinned top bar, if it is pinned.
      const bar = document.querySelector<HTMLElement>(".topbar");
      const pinned = bar && ["sticky", "fixed"].includes(getComputedStyle(bar).position) ? bar.offsetHeight : 0;
      const phone = window.matchMedia("(max-width: 759px)").matches;
      const top = pinned - (chips.offsetTop - 8);
      filters.style.top = phone ? `${top}px` : "";
      // The table box fills the screen below the pinned top bar and filters.
      document.documentElement.style.setProperty("--table-top", `${top + filters.offsetHeight}px`);
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(filters);
    window.addEventListener("resize", place);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", place);
    };
  }, [tab]);
  const [edges, setEdges] = useState({ scrolled: false, end: true });
  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const scrolled = el.scrollLeft > 2;
    const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2;
    setEdges((e) => (e.scrolled === scrolled && e.end === end ? e : { scrolled, end }));
  }, []);

  const filtered = useMemo(() => {
    const weekStart = session ? addDays(session, -6) : today;
    const ipoSince = addDays(today, -IPO_DAYS);
    const list = rows.filter((r) => {
      if (r.type !== tab) return false;
      if (stackedOnly && !isStacked(r.emaOrder)) return false;
      if (rsi70Only && !r.rsi70) return false;
      if (ipoOnly && !(r.listedOn && r.listedOn >= ipoSince)) return false;
      if (fnoActive && !fnoSet?.has(r.symbol)) return false;
      if (strongActive && !strongTheme(r.symbol)) return false;
      if (!inThemes(r.symbol)) return false;
      if (!inZone(r.channelDev, zone)) return false;
      if (range === "session" && r.date !== session) return false;
      if (range === "week" && r.date < weekStart) return false;
      if (q && !r.symbol.includes(q) && !r.name.toUpperCase().includes(q)) return false;
      return true;
    });

    // Newest date first; within a date, by the chosen column (blanks last), else A–Z.
    const by = sortBy && !(sortBy.key === "delta" && tab !== "breakout") ? sortBy : null;
    return list.sort((a, b) => {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      if (by) {
        const va = sortValue(a, by.key);
        const vb = sortValue(b, by.key);
        if (va == null || vb == null) {
          if (va != null) return -1;
          if (vb != null) return 1;
        } else if (va !== vb) return by.dir === "desc" ? vb - va : va - vb;
      }
      return a.symbol.localeCompare(b.symbol);
    });
  }, [rows, tab, stackedOnly, rsi70Only, ipoOnly, fnoActive, fnoSet, strongActive, strongTheme, inThemes, zone, range, q, session, today, sortBy]);

  // The first screenful paints straight away; the rest a moment later (fast tab switches on phones).
  const [drawn, drawEnd] = useProgressive(limit, tab);
  const visible = filtered.slice(0, drawn);
  // The chart's next / previous follow this tab, with its filters and order.
  useEffect(() => {
    if (tab === "dot" || tab === "breakout") publishList(tab === "breakout" ? "GD Breakout" : "GD", filtered.map((r) => ({ exchange: r.exchange, symbol: r.symbol })));
  }, [filtered, tab]);

  useEffect(() => {
    measure();
    const el = scroller.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure, tab, visible.length]);
  const groupSizes = useMemo(() => {
    const m = new Map<string, number>();
    filtered.forEach((r) => m.set(r.date, (m.get(r.date) ?? 0) + 1));
    return m;
  }, [filtered]);

  const filtersActive = stackedOnly || rsi70Only || ipoOnly || fnoActive || strongActive || themes.picked || zone !== "any" || range !== "all" || q.length > 0;
  const ipoSince = addDays(today, -IPO_DAYS);

  // The day's stocks as currently filtered, for the share image (A–Z, all of them, not just the shown page).
  const shareDay = (date: string, exchange: SignalRow["exchange"]) =>
    setSharing({
      type: tab as SignalType,
      date,
      exchange,
      stocks: filtered
        .filter((r) => r.date === date)
        .sort((a, b) => a.symbol.localeCompare(b.symbol))
        .map((r) => ({ symbol: r.symbol, ipo: Boolean(r.listedOn && r.listedOn >= ipoSince), shade: r.shade })),
    });

  const clearFilters = () => {
    setQuery("");
    setStackedOnly(false);
    setRsi70Only(false);
    setIpoOnly(false);
    setFnoOnly(false);
    setStrongOnly(false);
    themes.clear();
    setZone("any");
    setRange("all");
    setLimit(PAGE);
  };

  // Opened from inside the app (the chart's Back), the address may change only after this first render:
  // read the tab from it again once loaded.
  useEffect(() => {
    const fromUrl = tabFromUrl(showThemes, showRs);
    setTab((cur) => (cur === fromUrl ? cur : fromUrl));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The chart's Back button returns to this tab (not always Today), even from a chart in a new tab.
  useEffect(() => {
    try {
      window.localStorage.setItem("lb_screener_tab", tab);
      if (isStockList(tab)) window.localStorage.setItem("lb_setup_tab", tab);
    } catch {
      // private mode: Back goes to the default tab
    }
  }, [tab]);
  useEffect(() => saveScreenerRest(exchange, isWeekly), [exchange, isWeekly]);

  // Each tab keeps its scroll position (this browser tab only), so coming back from a chart or another
  // section continues where the member left off. The list may draw in steps, so try for a moment.
  const tabNow = useRef<Tab | null>(tab);
  tabNow.current = pick === tab ? tab : null; // mid-switch the page is a loader: don't record its scroll
  // A page still being put back where it was is short at first: its place must not be saved from that.
  const placing = useRef(true);
  useEffect(() => {
    let raf = 0;
    const save = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        // Leaving for a chart: the loading screen is short, so the browser pulls the scroll up; not the member's.
        if (!tabNow.current || window.location.pathname !== "/" || !document.querySelector("tbody, .today, .theme-row, .mini-card, .watch-row")) return;
        try {
          if (!placing.current) window.sessionStorage.setItem(`lb_scroll_${tabNow.current}`, String(Math.round(window.scrollY)));
        } catch {
          // private mode: nothing kept
        }
      });
    };
    window.addEventListener("scroll", save, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", save);
    };
  }, []);
  useEffect(() => {
    if (pick !== tab) return;
    let want = 0;
    try {
      want = Number(window.sessionStorage.getItem(`lb_scroll_${tab}`)) || 0;
    } catch {
      want = 0;
    }
    let tries = 0;
    let stop = false;
    const done = () => {
      stop = true;
      placing.current = false;
    };
    // The member scrolls, taps or types: leave it to them.
    const by = ["touchstart", "wheel", "pointerdown", "keydown"] as const;
    by.forEach((e) => window.addEventListener(e, done, { passive: true, once: true }));
    const go = () => {
      if (stop) return;
      window.scrollTo(0, want);
      // Themes take a moment to arrive, and the page is short until then.
      if (Math.abs(window.scrollY - want) > 2 && ++tries < 160) setTimeout(go, 50);
      else done();
    };
    go();
    return () => {
      stop = true;
      placing.current = true;
      by.forEach((e) => window.removeEventListener(e, done));
    };
  }, [tab, pick]);

  const selectTab = (value: Tab) => {
    setPick(value);
    const seq = ++pickSeq.current;
    // Two frames: the highlight and loader paint first, then the page is drawn.
    requestAnimationFrame(() =>
      setTimeout(() => {
        if (seq !== pickSeq.current) return; // tapped another tab meanwhile
        setTab(value);
      }, 0),
    );
    // Keep the tab in the address, so a reload or a shared link opens it.
    const url = new URL(window.location.href);
    if (value === "today") url.searchParams.delete("tab");
    else url.searchParams.set("tab", value);
    replaceUrl(`${url.pathname}${url.search}`);
  };

  // The pages inside Today: a step of its own, so Back (the phone's too) returns to Today.
  const fromToday = useRef(false);
  const openInside = (page: "gainers" | "setups" | "calendar" | "listed") => {
    fromToday.current = true;
    window.history.pushState(null, "", window.location.href);
    selectTab(page);
  };
  const closeInside = () => {
    if (fromToday.current) window.history.back();
    else selectTab("today");
    fromToday.current = false;
  };

  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const i = LISTS.findIndex((value) => value === pick);
    const next =
      e.key === "Home" ? 0 : e.key === "End" ? LISTS.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + LISTS.length) % LISTS.length;
    selectTab(LISTS[next]);
    document.getElementById(`tab-${LISTS[next]}`)?.focus();
  };

  useEffect(() => {
    if (loading || !window.matchMedia("(max-width: 759px)").matches) return;
    const t = setTimeout(warmTabs, 1500);
    return () => clearTimeout(t);
  }, [loading]);
  const listFirst = rows[0]?.symbol ?? null;
  useEffect(() => {
    if (loading || !window.matchMedia("(max-width: 759px)").matches) return;
    const warm = () => !document.hidden && warmChart(router, lastChartUrl(exchange ?? "NSE", listFirst));
    const t = setTimeout(warm, 400);
    document.addEventListener("visibilitychange", warm); // back in the app after a while: warm again
    return () => {
      clearTimeout(t);
      document.removeEventListener("visibilitychange", warm);
    };
  }, [loading, router, exchange, listFirst, pick]);

  // Phones: the bottom bar's sections. Stocks holds the five lists (switched at the top).
  const [menuOpen, setMenuOpen] = useState(false);
  useBackCloses("menu", menuOpen, () => setMenuOpen(false));
  // Back to a place where another tab was open: that tab again.
  useEffect(() => {
    const pop = () => {
      if (window.location.pathname !== "/") return;
      const t = tabFromUrl(showThemes, showRs);
      pickSeq.current++; // a tab tapped just before, still to be drawn, is not wanted any more
      setPick(t);
      setTab(t);
    };
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, [showThemes, showRs]);
  useEffect(() => {
    // Back from a page opened in the Menu (Model Book, Help…): the Menu, as it was left.
    if (wasOpen("menu")) setMenuOpen(true);
    if (new URLSearchParams(window.location.search).get("menu") !== "1") return;
    setMenuOpen(true);
    // Once only: coming back from a chart later must not open the menu again.
    const url = new URL(window.location.href);
    url.searchParams.delete("menu");
    window.history.replaceState(null, "", `${url.pathname}${url.search}`);
  }, []);
  const inLists = isStockList(pick);
  const section: PhoneSection = menuOpen || pick === "watch" ? "menu" : insideToday(pick) ? "today" : pick === "today" || pick === "themes" ? pick : "setups";
  const go = (t: Tab) => {
    if (menuOpen) dropOver(); // Back from the tab chosen in the Menu: the one before
    setMenuOpen(false);
    selectTab(t);
  };
  // Stocks opens the list last open.
  const goTo = (to: Section) => {
    const last = lastList();
    go(to !== "stocks" ? to : inLists ? pick : last === "rs" && !showRs ? "breakout" : last);
  };
  // The top bar's menu (computers) moves within this page through this.
  const goRef = useRef(goTo);
  goRef.current = goTo;
  const place: Section = insideToday(pick) ? "today" : pick === "today" || pick === "themes" ? pick : "stocks";
  const firstSymbol = rows[0]?.symbol ?? null;
  useEffect(() => setOnPage({ section: place, go: (to) => goRef.current(to), showThemes, exchange, symbol: firstSymbol }), [place, showThemes, exchange, firstSymbol]);
  useEffect(() => () => setOnPage(null), []);
  const phoneOn: Partial<Record<PhoneSection, () => void>> = {
    today: () => goTo("today"),
    setups: () => goTo("stocks"),
    themes: () => goTo("themes"),
    chart: () => {
      // The chart's bottom bar then steps back to this list, already loaded.
      try {
        window.sessionStorage.setItem(BACK_KEY, window.location.pathname + window.location.search);
      } catch {
        // private mode: it opens the list afresh
      }
      // Back from the chart shows the list, not the Menu: the chart takes the Menu's step.
      const to = lastChartUrl(exchange ?? "NSE", rows[0]?.symbol ?? null);
      if (menuOpen && dropOver()) router.replace(to);
      else router.push(to);
    },
    menu: () => setMenuOpen(true),
  };

  const sessionChip = session ? (session === today ? "Today" : shortDate(session)) : "Latest";

  const Head = ({ label, right, sortKey }: { label: React.ReactNode; right?: boolean; sortKey?: SortKey }) => {
    if (!sortKey)
      return (
        <th className={right ? "right" : undefined} scope="col" role="columnheader">
          {label}
        </th>
      );
    const active = sortBy?.key === sortKey ? sortBy.dir : null;
    return (
      <th
        className={right ? "right sortable" : "sortable"}
        scope="col"
        role="columnheader"
        aria-sort={active === "desc" ? "descending" : active === "asc" ? "ascending" : "none"}
      >
        <button
          type="button"
          className={active ? "sort-head on" : "sort-head"}
          data-sort={sortKey}
          onClick={() => cycleSort(sortKey)}
          title={active === "desc" ? "High to low within each day. Tap for low to high" : active === "asc" ? "Low to high within each day. Tap to clear" : "Sort within each day"}
        >
          {label}
          {active === "desc" ? (
            <ArrowDown size={12} strokeWidth={2.5} aria-hidden="true" />
          ) : active === "asc" ? (
            <ArrowUp size={12} strokeWidth={2.5} aria-hidden="true" />
          ) : (
            <ArrowUpDown size={12} strokeWidth={2} aria-hidden="true" />
          )}
        </button>
      </th>
    );
  };

  // The filters in use, beside the Filters button: a tap takes one off.
  const reset = (off: () => void) => () => {
    off();
    setLimit(PAGE);
  };
  const ranges = (
    isWeekly
      ? [
          ["all", `${Math.round(Math.max(lookbackDays, 365) / 7)} weeks`],
          ["week", "This week"],
        ]
      : [
          ["all", `${lookbackDays} days`],
          ["week", "This week"],
          ["session", sessionChip],
        ]
  ) as [Range, string][];
  const zoneName = zone === "below4" ? "<4" : zone;
  const active = activeFilters([
    [range !== "all", ranges.find(([v]) => v === range)?.[1] ?? sessionChip, reset(() => setRange("all"))],
    [stackedOnly, "Stacked EMAs", reset(() => setStackedOnly(false))],
    [rsi70Only, "RSI 70+", reset(() => setRsi70Only(false))],
    [ipoOnly, "IPOs", reset(() => setIpoOnly(false))],
    [fnoActive, "FnO", reset(() => setFnoOnly(false))],
    [strongActive, "Strong themes", reset(() => setStrongOnly(false))],
    [themes.picked, themes.label, reset(themes.clear)],
    [zone !== "any", `Channel ${zoneName}`, reset(() => setZone("any"))],
  ]);

  const header = (
    <thead className="results-head">
      <tr role="row">
        <th scope="col" role="columnheader">
          <span className="sr-only">Signal</span>
        </th>
        <Head label="Stock" />
        {has.has("gd") && <Head label="GD" right />}
        {has.has("breakout") && <Head label="Breakout" right />}
        {has.has("ltp") && <Head label={<LtpHead live={live} />} right />}
        {has.has("ema") && <Head label="EMA order" sortKey="ema" />}
        {has.has("vol") && <Head label="Volume" right sortKey="vol" />}
        {has.has("delta") && <Head label="Delta" right sortKey="delta" />}
        {has.has("adr") && <Head label="ADR %" right sortKey="adr" />}
        {has.has("rsi") && <Head label="RSI" right sortKey="rsi" />}
        {has.has("high") && <Head label="52W High" right sortKey="high" />}
        <th scope="col" role="columnheader" className="c-open-head">
          <span className="sr-only">Open chart</span>
        </th>
      </tr>
    </thead>
  );


  // Phones: the selected tab's name takes the place of "LuxBoom" beside the logo in the top bar.
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--app-title", JSON.stringify(isStockList(tab) ? "Stocks" : PAGE_TITLE[tab]));
    root.dataset.appTitle = "on";
    return () => {
      root.style.removeProperty("--app-title");
      delete root.dataset.appTitle;
    };
  }, [tab]);

  return (
    <>
      <h1 className="sr-only">LuxBoom {isStockList(pick) ? "stock screener" : PAGE_TITLE[pick]}</h1>
      {/* Left and Right arrows move between the lists; only the selected one is in the Tab order. */}
      <div className="tabs signal-tabs" hidden={!inLists}>
        <div className="tablist" ref={tabRow} role="tablist" aria-label="Stock lists" tabIndex={-1} onKeyDown={onTabKey}>
          {LISTS.map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              id={`tab-${value}`}
              className="tab"
              aria-selected={pick === value}
              aria-controls="results"
              tabIndex={pick === value ? 0 : -1}
              onClick={() => selectTab(value)}
            >
              {LIST_LABEL[value]}
            </button>
          ))}
        </div>
      </div>

      {inLists && (
        <div className="setup-seg" ref={setupRow} role="group" aria-label="Stock lists">
          {LISTS.map((value) => (
            <button key={value} type="button" className="setup-seg-item" aria-pressed={pick === value} onClick={() => selectTab(value)}>
              {LIST_LABEL[value]}
            </button>
          ))}
        </div>
      )}
      <PhoneNav section={section} showThemes={showThemes} on={phoneOn} leaving={LEAVING} />
      <PhoneMenu
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        isAdmin={isAdmin}
        demo={demo}
        onWatch={() => go("watch")}
        viewer={viewer}
        times={menuTimes ?? null}
      />
      <StockFinder demo={demo} exchange={exchange as Exchange} />

      {pick !== tab ? (
        <div id="results" role={inLists ? "tabpanel" : undefined} aria-labelledby={inLists ? `tab-${pick}` : undefined} aria-busy="true">
          <TableLoader label="Loading" />
        </div>
      ) : tab === "today" ? (
        <div id="results">
          {themes.panel}
          <Today
            rows={daily.rows}
            scannedAt={daily.scannedAt}
            loading={daily.loading}
            today={today}
            exchange={exchange as Exchange}
            demo={demo}
            showThemes={showThemes}
            showRs={showRs}
            onList={(list) => {
              // Today counts daily signals: the list opens on daily too.
              if (isWeekly) onTimeframe?.("D");
              go(list);
            }}
            onThemes={(opens) => {
              themesOpensWith.setups = opens === "setups";
              go("themes");
            }}
            onTheme={themes.show}
            onWatch={() => go("watch")}
            onGainers={() => openInside("gainers")}
            onListed={() => openInside("listed")}
            onSetups={() => openInside("setups")}
            onCalendar={(part, ipo) => {
              calendarOpensWith.part = part;
              calendarOpensWith.ipo = ipo ?? null;
              openInside("calendar");
            }}
          />
        </div>
      ) : tab === "gainers" ? (
        <div id="results" role="region" aria-label="Top gainers">
          <Gainers demo={demo} scannedAt={daily.scannedAt} today={today} showThemes={showThemes} onBack={closeInside} />
        </div>
      ) : tab === "listed" ? (
        <div id="results" role="region" aria-label="Recently listed">
          <RecentlyListed demo={demo} onBack={closeInside} />
        </div>
      ) : tab === "setups" ? (
        <div id="results" role="region" aria-label="Best setups">
          <Setups demo={demo} scannedAt={daily.scannedAt} onBack={closeInside} />
        </div>
      ) : tab === "calendar" ? (
        <div id="results" role="region" aria-label="Results and IPOs">
          <CalendarPage demo={demo} today={today} onBack={closeInside} canShare={canShare || demo} />
        </div>
      ) : tab === "watch" ? (
        <div id="results" role="region" aria-label="Watch list">
          <h2 className="watch-title">Watch list</h2>
          <WatchTab demo={demo} />
        </div>
      ) : tab === "scan" ? (
        <div id="results" role="tabpanel" aria-labelledby="tab-scan">
          <ScanTab demo={demo} isAdmin={isAdmin || demo} showThemes={showThemes} />
        </div>
      ) : tab === "themes" ? (
        <div id="results">
          <Themes demo={demo} isAdmin={isAdmin} exchange={exchange} />
        </div>
      ) : tab === "rt" ? (
        <div id="results" role="tabpanel" aria-labelledby="tab-rt">
          <RtScreener
            exchange={exchange as Exchange}
            today={today}
            demo={demo}
            showThemes={showThemes}
            canShare={canShare}
            scannedAt={scannedAt}
            timeframe={timeframe}
            onTimeframe={onTimeframe}
          />
        </div>
      ) : tab === "rs" ? (
        <div id="results" role="tabpanel" aria-labelledby="tab-rs">
          <RsScreener
            exchange={exchange as Exchange}
            today={today}
            demo={demo}
            benchmarkName={rsBenchmarkName}
            showThemes={showThemes}
            canShare={canShare}
            timeframe={timeframe}
            onTimeframe={onTimeframe}
          />
        </div>
      ) : (
      <>
      {themes.panel}
      <div className="filters" ref={filtersRef}>
        <label className="search">
          <span className="sr-only">Search stocks</span>
          <Search size={17} strokeWidth={1.75} aria-hidden="true" />
          <input
            type="search"
            inputMode="search"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="Search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(PAGE);
            }}
          />
        </label>

        <div className="chips" role="group" aria-label="Filters" ref={chipsRef}>
          {onTimeframe && <TimeframeSelect value={timeframe} onChange={onTimeframe} />}
          <FilterPanel active={active} found={loading ? undefined : filtered.length} onClear={clearFilters}>
            <FilterGroup title="When">
              <FilterRow>
                {ranges.map(([value, label]) => (
                  <button key={value} type="button" className="chip" aria-pressed={range === value} onClick={reset(() => setRange(value))}>
                    {label}
                  </button>
                ))}
              </FilterRow>
            </FilterGroup>
            <FilterGroup title="Show only">
              <FilterToggle label="Stacked EMAs" hint="10 above 20 above 50 above 200" on={stackedOnly} onChange={reset(() => setStackedOnly((v) => !v))} />
              <FilterToggle label="RSI 70+" hint="Closed above 70 for the first time on the latest day" on={rsi70Only} onChange={reset(() => setRsi70Only((v) => !v))} />
              <FilterToggle label="IPOs" hint="Listed in the last 6 months" on={ipoOnly} onChange={reset(() => setIpoOnly((v) => !v))} />
              {exchange === "NSE" && (
                <FilterToggle
                  label="FnO"
                  hint={fnoError ? "Couldn't load the F&O list. Try again in a moment." : "Has futures and options on NSE"}
                  on={fnoOnly}
                  onChange={reset(() => {
                    setFnoError(false);
                    setFnoOnly((v) => !v);
                  })}
                />
              )}
              {themes.ready && <FilterToggle label="Strong themes" hint="Its strongest theme is Emerging or Leading" on={strongOnly} onChange={reset(() => setStrongOnly((v) => !v))} />}
            </FilterGroup>
            <FilterGroup title="Narrow by">
              <FilterRow>
                {themes.filter(() => setLimit(PAGE))}
                <ChannelFilter zone={zone} onChange={(z) => reset(() => setZone(z))()} />
              </FilterRow>
            </FilterGroup>
          </FilterPanel>
          {view === "table" && cols.button}
          <ViewToggle view={view} onChange={setView} />
          <ActiveFilters active={active} />
        </div>
      </div>

      <div id="results" role="tabpanel" aria-labelledby={`tab-${tab}`} aria-live="polite">
        {loading ? (
          <TableLoader label={`Loading ${exchange} stocks`} />
        ) : filtered.length === 0 ? (
          <div className="empty">
            <p>
              {filtersActive
                ? "No stocks match these filters."
                : tab === "dot"
                  ? `No GDs in the last ${lookbackDays} days.`
                  : `No GD breakouts in the last ${lookbackDays} days.`}
            </p>
            {filtersActive && (
              <button type="button" className="button" onClick={clearFilters}>
                Clear filters
              </button>
            )}
          </div>
        ) : view === "grid" ? (
          <>
            <MiniChartGrid tf={timeframe === "W" ? "W" : "D"} label="Stock charts" items={filtered.map((r) => ({ exchange: r.exchange, symbol: r.symbol, name: r.name, note: dayLabel(r.date, today) }))} />
            <SiteFooter className="box-footer" />
          </>
        ) : (
          <div className="table-frame" data-scrolled={edges.scrolled} data-end={edges.end}>
            <div className="table-scroll" data-wide={cols.wide} ref={scroller} onScroll={measure}>
              <table className="list" role="table" data-tab={tab} style={cols.style}>
                <caption className="sr-only">
                  {tab === "dot" ? "GD stocks" : "GD Breakout stocks"}, {filtered.length} results
                </caption>
                {cols.cols}
                {header}
                <tbody>
                  {visible.map((row, i) => {
                    const newGroup = (i === 0 || visible[i - 1].date !== row.date);
                    return (
                      <Fragment key={row.id}>
                        {newGroup && (
                          <tr className="group-row" role="row">
                            <th colSpan={cols.span} scope="colgroup" role="rowheader">
                              <span className="group-label">
                                <span className="stamp">{dayLabel(row.date, today, true)}</span>
                                <span className={tab === "dot" ? "group-count dot" : "group-count breakout"}>
                                  {groupSizes.get(row.date)} {groupSizes.get(row.date) === 1 ? "stock" : "stocks"}
                                </span>
                                {canShare && (
                                  <button
                                    type="button"
                                    className="group-share"
                                    onClick={() => shareDay(row.date, row.exchange)}
                                    aria-label={`Share ${dayLabel(row.date, today, true)} as an image`}
                                  >
                                    <Share2 size={13} strokeWidth={2} aria-hidden="true" />
                                    Share
                                  </button>
                                )}
                              </span>
                            </th>
                          </tr>
                        )}
                        <tr className="row" role="row" onClick={(e) => pickChart(e, row.exchange, row.symbol, isWeekly ? "W" : "D")}>
                          <td role="cell" className="c-mark">
                            {row.type === "dot" ? (
                              <span className={`mark-dot ${row.shade}`} title={row.shade === "dark" ? "Dark GD" : "Light GD"} />
                            ) : (
                              <DiamondMark size={12} />
                            )}
                          </td>
                          <td role="cell" className="c-stock">
                            <Link
                              className="symbol"
                              href={chartUrl(row.exchange, row.symbol, isWeekly ? "W" : "D")}
                              prefetch={false}
                              title={row.name}
                              onClick={(e) => pickChart(e, row.exchange, row.symbol, isWeekly ? "W" : "D")}
                            >
                              {row.symbol}
                            </Link>
                            <WatchStar demo={demo} exchange={row.exchange} symbol={row.symbol} />
                            <FlagTag exchange={row.exchange} symbol={row.symbol} />
                            <StockSub listed={row.listedOn && row.listedOn >= ipoSince ? row.listedOn : null} tag={themes.tag(row.symbol)} />
                          </td>
                          {has.has("gd") && (
                            <td role="cell" className="c-date">
                              <span className="stamp">{row.type === "dot" ? <Stamp ymd={row.date} today={today} /> : row.dotDate ? <Stamp ymd={row.dotDate} today={today} /> : "—"}</span>
                            </td>
                          )}
                          {has.has("breakout") && (
                            <td role="cell" className="c-date">
                              {/* A breakout today stands out in purple. */}
                              <span className={row.date === today ? "stamp today-breakout" : "stamp"}>
                                <Stamp ymd={row.date} today={today} />
                              </span>
                            </td>
                          )}
                          {has.has("ltp") && (
                            <td role="cell" className="c-close">
                              ₹{price.format(row.close)}
                            </td>
                          )}
                          {has.has("ema") && (
                            <td role="cell" className="c-ema">
                              <EmaOrder order={row.emaOrder} />
                            </td>
                          )}
                          {has.has("vol") && (
                            <td role="cell" className={row.rvol >= 2 ? "c-vol metric-hot" : "c-vol"}>
                              {row.rvol.toFixed(1)}×
                            </td>
                          )}
                          <MetricCells row={row} has={has} />
                          <td role="cell" className="c-open">
                            <ArrowUpRight size={16} strokeWidth={1.75} aria-hidden="true" />
                          </td>
                        </tr>
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
              <div ref={drawEnd} aria-hidden="true" />
              {/* After the last row, inside the table box: on phones nothing sits below the box, so the
                  page stops exactly where the box is pinned under the filters. */}
              <div className="box-tail">
                {filtered.length > limit && (
                  <div className="more">
                    <button type="button" className="button" onClick={() => setLimit((l) => l + PAGE)}>
                      Show more ({filtered.length - limit} left)
                    </button>
                  </div>
                )}
                <SiteFooter className="box-footer" />
              </div>
            </div>
          </div>
        )}
      </div>
      </>
      )}
      {canShare && <ShareDialog request={sharing} onClose={closeShare} />}
    </>
  );
}

/** Delta (GD Breakout only), ADR %, RSI and distance from the 52-week high. Strong readings (volume ≥ 2×, ADR above 4%, RSI 55+) are green. */
function MetricCells({ row, has }: { row: SignalRow; has: Set<ColKey> }) {
  const d = delta(row);
  return (
    <>
      {has.has("delta") && (
        <td role="cell" className={d == null ? "c-num" : d > 0 ? "c-num up" : d < 0 ? "c-num down" : "c-num"}>
          {d == null ? "—" : signed(d)}
        </td>
      )}
      {has.has("adr") && (
        <td role="cell" className="c-num">
          <AdrPill value={row.adrPct} />
        </td>
      )}
      {has.has("rsi") && (
        <td role="cell" className="c-num">
          <RsiPill value={row.rsi} />
        </td>
      )}
      {has.has("high") && (
        <td role="cell" className="c-num">
          {row.fromHigh52 == null ? "—" : row.fromHigh52 > -0.05 ? "At high" : signed(row.fromHigh52)}
        </td>
      )}
    </>
  );
}
