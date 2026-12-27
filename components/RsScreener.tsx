"use client";

import { WatchStar } from "@/components/WatchStar";

import Link from "next/link";
import { useKept, useKeptSearch } from "@/lib/kept";
import { chartUrl } from "@/lib/chart/url";
import { pickChart } from "@/components/ChartPicker";
import { score } from "@/lib/figures";
import { AdrPill } from "@/components/AdrPill";
import { RsiPill } from "@/components/RsiPill";
import { ArrowUpRight, Check, ChevronDown, Info, RotateCcw, Search, Share2 } from "lucide-react";
import { Fragment, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { publishList } from "@/lib/chart/list";
import { ActiveFilters, activeFilters, FilterGroup, FilterPanel, FilterRow, FilterToggle, type ListColumn, StockSub, useInStrip, useListColumns } from "@/components/ListTools";
import { EmaOrder } from "@/components/EmaOrder";
import { SortHead } from "@/components/SortHead";
import { isStacked } from "@/lib/ema";
import { byValue, emaScore, nextSort, type SortState } from "@/lib/sort";
import { useThemeTags } from "@/components/useThemeTags";
import { TableLoader } from "@/components/TableLoader";
import { ShareDialog, type ShareRequest } from "@/components/ShareDialog";
import { dayLabel, shortDate } from "@/lib/dates";
import {
  cleanRatings,
  DEFAULT_DVRS_FILTERS,
  DEFAULT_RS_FILTERS,
  flagsOf,
  MS_OPTIONS,
  ratingOf,
  RS_RATINGS,
  TS_OPTIONS,
  trendSymbol,
  type RatingFilter,
  type RatingKey,
  type RsFilters,
  type RsFlag,
  type RsLine,
  type RsRow,
  type ScoreFilter,
} from "@/lib/rs";
import { loadFno } from "@/lib/fno";
import { LtpHead } from "@/components/LtpHead";
import { useLiveOver } from "@/lib/live-prices";
import { quoteOf } from "@/lib/live-shared";
import { fetchRs, type RsResult } from "@/lib/rs-query";
import { MiniChartGrid, useViewMode, ViewToggle } from "@/components/MiniChartGrid";
import { SiteFooter } from "@/components/SiteFooter";
import { ChipSelect, TimeframeSelect } from "@/components/TimeframeSelect";
import type { Exchange, Timeframe } from "@/lib/types";
import "./rs.css";
import { useProgressive } from "@/lib/progressive";
import { FlagTag } from "@/components/FlagTag";

const PAGE = 100;

const RS_LINES: [RsLine, string][] = [
  ["luxrs", "LuxRS"],
  ["dvrs", "DVRS"],
];

type RsSortKey = "ts" | "ms" | "rsNh" | "rsBefore" | "bg" | "high" | "ema" | "vol" | "adr" | "rsi" | "tt" | RatingKey;

type RsCol = RsSortKey | "ltp" | "day";
const PERIODS = RS_RATINGS.filter((r) => r.key !== "m12");
const COLUMNS: ListColumn<RsCol>[] = [
  { key: "ltp", label: "LTP", hint: "Last price", w: 84, pw: 76, usual: true, phone: true },
  { key: "ts", label: "Trend", hint: "Trend Score, −100 to +100", w: 76, pw: 64, usual: true, phone: true },
  { key: "ms", label: "Momentum", hint: "Momentum Score, −100 to +100", w: 64, pw: 58, usual: true },
  { key: "m12", label: "RS", hint: "RS Rating, 1 to 99, against all stocks", w: 56, pw: 42, usual: true, phone: true },
  ...PERIODS.map((r) => ({ key: r.key, label: r.key === "days" ? "RS days" : `RS ${r.label}`, hint: r.key === "days" ? "Days it beat the benchmark" : "RS Rating over that period", w: 56, pw: 56 })),
  { key: "tt", label: "TT", hint: "Passes the Trend Template", w: 50, pw: 52 },
  { key: "rsNh", label: "RS NH", hint: "RS line at a new 52-week high", w: 68, pw: 62 },
  { key: "rsBefore", label: "RS > P", hint: "RS new high before price", w: 68, pw: 62 },
  { key: "bg", label: "Background", hint: "The trend background, and crosses that day", w: 108, pw: 100, usual: true },
  { key: "day", label: "Day vs market", hint: "Its move and the benchmark's", w: 128, pw: 132, usual: true },
  { key: "high", label: "52W High", hint: "Distance from the 52-week high", w: 88, pw: 76, usual: true },
  { key: "ema", label: "EMA order", hint: "10, 20, 50 and 200, highest first; green when stacked", w: 130, pw: 122 },
  { key: "vol", label: "Volume", hint: "Against its usual volume", w: 54, pw: 52 },
  { key: "adr", label: "ADR %", hint: "Average daily range", w: 74, pw: 70 },
  { key: "rsi", label: "RSI", hint: "14-period RSI", w: 58, pw: 46 },
];

function rsValue(r: RsRow, key: RsSortKey): number | null {
  switch (key) {
    case "rsNh":
      return Number(r.rsNh);
    case "rsBefore":
      return Number(r.rsBefore);
    case "bg":
      // Started today ranks above an ongoing background, then a crossing, then none.
      return (r.bgStarted ? 4 : r.bg ? 2 : 0) + (r.strongBull ? 1 : r.trendUp || r.lineUp ? 0.5 : 0);
    case "high":
      return r.fromHigh52;
    case "ema":
      return r.emaOrder.length ? emaScore(r.emaOrder) : null;
    case "vol":
      return r.rvol;
    case "adr":
      return r.adrPct;
    case "tt":
      return Number(Boolean(r.tt));
    case "m1":
    case "m3":
    case "m6":
    case "m9":
    case "m12":
    case "days":
      return ratingOf(r, key);
    default:
      return r[key] ?? null;
  }
}
const price = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Results kept for the life of the tab, per exchange and filter set, so going back is instant.
const memory = new Map<string, { result: RsResult; at: number }>();
const FRESH_MS = 2 * 60 * 1000;

function signedPct(n: number | null | undefined, places = 2) {
  if (n == null) return "—";
  const r = Number(n.toFixed(places));
  return `${r > 0 ? "+" : r < 0 ? "−" : ""}${Math.abs(r).toFixed(places)}%`;
}

/** Bullish above 10, bearish below −10, neutral between, as in the indicator's table. */
const scoreTone = (n: number | null) => (n == null ? "flat" : n > 10 ? "up" : n < -10 ? "down" : "flat");

/** In the Trend Score menu: upward crosses, on the session the row belongs to. [flag, menu text, on the chip] */
const TS_CROSSES: [RsFlag, string, string][] = [
  ["trendUp", "Crossed above 0", "↑0"],
  ["strongBull", "Crossed above 60", "↑60"],
];

/** "TS ≥ 20", "TS 10–20", or null when any. */
function scoreLabel(prefix: string, f: ScoreFilter) {
  if (f.mode === "any") return null;
  return f.mode === "min" ? `${prefix} ≥ ${f.min}` : `${prefix} ${f.min}–${f.max}`;
}

const goodFilters = (f: RsFilters) => Boolean(f?.ts?.mode && f.ms?.mode && Array.isArray(f.flags)) && f.flags.every((x) => flagsOf(f.line).some(([k]) => k === x));

const sameFilter = (a: ScoreFilter, b: ScoreFilter) => JSON.stringify(a) === JSON.stringify(b);

type Props = {
  showThemes?: boolean;
  exchange: Exchange;
  today: string;
  demo: boolean;
  /** Shown until the first readings arrive. */
  benchmarkName: string;
  /** Share images are for the admin, like the screener's. */
  canShare?: boolean;
  /** Daily (default) or weekly candles, shared with the signal tabs. */
  timeframe?: Timeframe;
  onTimeframe?: (tf: Timeframe) => void;
};

export function RsScreener({ exchange, today, demo, benchmarkName, showThemes = false, canShare = false, timeframe = "D", onTimeframe }: Props) {
  const [sharing, setSharing] = useState<ShareRequest | null>(null);
  const [view, setView] = useViewMode();
  const closeShare = useCallback(() => setSharing(null), []);
  // LuxRS or DVRS: the same screen and shared chips; each line keeps its own conditions.
  const [line, setLine] = useKept<RsLine>("rs.line", "luxrs", { ok: (v) => v === "luxrs" || v === "dvrs" });
  const dv = line === "dvrs";
  const [luxFilters, setLuxFilters] = useKept<RsFilters>("rs.filters", DEFAULT_RS_FILTERS, { ok: (f) => goodFilters(f) && !f.line });
  const [dvFilters, setDvFilters] = useKept<RsFilters>("rs.dvrsFilters", DEFAULT_DVRS_FILTERS, { ok: (f) => goodFilters(f) && f.line === "dvrs" });
  const [filters, setFilters, defaults] = dv ? [dvFilters, setDvFilters, DEFAULT_DVRS_FILTERS] : [luxFilters, setLuxFilters, DEFAULT_RS_FILTERS];
  const [query, setQuery] = useKeptSearch("rs.query");
  const [limit, setLimit] = useKept("rs.limit", PAGE, { share: false });
  // FnO: only stocks with futures & options (NSE).
  const [fnoOnly, setFnoOnly] = useKept("rs.fnoOnly", false);
  const [stackedOnly, setStackedOnly] = useKept("rs.stackedOnly", false);
  const [rsi70Only, setRsi70Only] = useKept("rs.rsi70Only", false);
  const [sort, setSort] = useKept<SortState<RsSortKey>>("rs.sort", null);
  const themes = useThemeTags({ demo, on: showThemes && exchange === "NSE", keep: "rs" });
  const { passes: inThemes } = themes;
  const onSort = (key: RsSortKey) => setSort((cur) => nextSort(cur, key));
  const fno = fnoOnly && exchange === "NSE";
  const key = `${exchange}|${timeframe}|${JSON.stringify(filters)}|${fno ? "fno" : "all"}`;
  const [result, setResult] = useState<RsResult | undefined>(() => memory.get(key)?.result);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const q = useDeferredValue(query.trim().toUpperCase());

  useEffect(() => {
    const cached = memory.get(key);
    if (cached) setResult(cached.result);
    if (cached && Date.now() - cached.at < FRESH_MS) return;
    let live = true;
    setLoading(true);
    (fno
      ? loadFno(demo).then((set) => fetchRs(exchange, filters, demo, [...set], timeframe))
      : fetchRs(exchange, filters, demo, null, timeframe)
    ).then(
      (r) => {
        memory.set(key, { result: r, at: Date.now() });
        if (!live) return;
        setResult(r);
        setError(null);
        setLoading(false);
      },
      () => {
        if (!live) return;
        setError(`Couldn't load the RS readings for ${exchange}. Check your connection and try again.`);
        setLoading(false);
      },
    );
    return () => {
      live = false;
    };
  }, [key, exchange, filters, demo, fno, timeframe]);

  // Weekly candles have the one RS Rating only.
  const weekly = timeframe === "W";
  const pickLine = (next: RsLine) => {
    if (next === line) return;
    setLine(next);
    // Never one line's stocks under the other's name while the new list loads.
    setResult(undefined);
    setLimit(PAGE);
  };
  const update = (next: Partial<RsFilters>) => {
    setFilters((f) => ({ ...f, ...next }));
    setLimit(PAGE);
  };
  const toggleFlag = (flag: RsFlag) =>
    update({ flags: filters.flags.includes(flag) ? filters.flags.filter((f) => f !== flag) : [...filters.flags, flag] });

  const isDefault =
    sameFilter(filters.ts, defaults.ts) &&
    sameFilter(filters.ms, defaults.ms) &&
    filters.flags.length === defaults.flags.length &&
    defaults.flags.every((f) => filters.flags.includes(f)) &&
    (weekly || !cleanRatings(filters.ratings)) &&
    !fnoOnly &&
    !stackedOnly &&
    !rsi70Only &&
    !themes.picked;
  const reset = () => {
    setFilters(defaults);
    setFnoOnly(false);
    setStackedOnly(false);
    setRsi70Only(false);
    themes.clear();
    setQuery("");
    setLimit(PAGE);
  };

  const set = (change: () => void) => () => {
    change();
    setLimit(PAGE);
  };
  const ratingOn = weekly ? undefined : cleanRatings(filters.ratings);
  // The filters in use, beside the Filters button: a tap takes one off.
  const active = activeFilters([
    [filters.ts.mode !== "any", scoreLabel("TS", filters.ts) ?? "", () => update({ ts: { mode: "any" } })],
    [filters.ms.mode !== "any", scoreLabel("MS", filters.ms) ?? "", () => update({ ms: { mode: "any" } })],
    ...RS_RATINGS.map((r): [unknown, string, () => void] => [
      ratingOn?.[r.key] != null,
      `RS ${r.label} ${ratingOn?.[r.key]}${r.key === "days" ? "%" : ""}+`,
      () => update({ ratings: cleanRatings({ ...ratingOn, [r.key]: undefined }) }),
    ]),
    ...flagsOf(line).map(([flag, label]): [unknown, string, () => void] => [filters.flags.includes(flag), label, () => toggleFlag(flag)]),
    [fnoOnly && exchange === "NSE", "FnO", set(() => setFnoOnly(false))],
    [stackedOnly, "Stacked EMAs", set(() => setStackedOnly(false))],
    [rsi70Only, "RSI 70+", set(() => setRsi70Only(false))],
    [themes.picked, themes.label, set(themes.clear)],
  ]);
  /** Every condition off, the usual one too: all stocks. (Reset brings the usual one back.) */
  const clearAll = () => {
    reset();
    setFilters({ ...defaults, flags: [] });
  };

  const filtered = useMemo(
    () => {
      const list = (result?.rows ?? []).filter(
        (r) => (!q || r.symbol.includes(q) || r.name.toUpperCase().includes(q)) && (!stackedOnly || isStacked(r.emaOrder)) && (!rsi70Only || r.rsi70) && inThemes(r.symbol),
      );
      // Newest day first; within a day, by the chosen column (blanks last), else as the database ordered them.
      if (sort) list.sort((a, b) => b.day.localeCompare(a.day) || byValue(rsValue(a, sort.key), rsValue(b, sort.key), sort.dir) || a.symbol.localeCompare(b.symbol));
      return list;
    },
    [result, q, stackedOnly, rsi70Only, inThemes, sort],
  );
  // The first screenful paints straight away; the rest a moment later (fast tab switches on phones).
  const [drawn, drawEnd] = useProgressive(limit, exchange + timeframe);
  const visible = filtered.slice(0, drawn);
  // The chart's next / previous follow this tab, with its filters and order.
  useEffect(() => publishList("RS", filtered.map((r) => ({ exchange: (r as { exchange?: string }).exchange ?? exchange, symbol: r.symbol }))), [filtered, exchange]);
  const groupSizes = useMemo(() => {
    const m = new Map<string, number>();
    filtered.forEach((r) => m.set(r.day, (m.get(r.day) ?? 0) + 1));
    return m;
  }, [filtered]);

  // Share a day's list as an image, titled after the conditions in use.
  const shareDay = (day: string) => {
    const names = flagsOf(line).filter(([f]) => filters.flags.includes(f)).map(([, , hint]) => hint.split(":")[0]);
    const title = names.length === 1 ? (dv ? `DVRS: ${names[0].toLowerCase()}` : names[0]) : dv ? "DVRS screener" : "RS screener";
    setSharing({
      type: "rs",
      date: day,
      exchange,
      title,
      stocks: filtered.filter((r) => r.day === day).map((r) => ({ symbol: r.symbol, ipo: false, shade: "dark" as const })),
    });
  };

  // Sideways-scroll edges on phones, as in the screener.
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
      const bar = document.querySelector<HTMLElement>(".topbar");
      const pinned = bar && ["sticky", "fixed"].includes(getComputedStyle(bar).position) ? bar.offsetHeight : 0;
      const phone = window.matchMedia("(max-width: 759px)").matches;
      const top = pinned - (chips.offsetTop - 8);
      filters.style.top = phone ? `${top}px` : "";
      // The table box fills the screen below the pinned top bar and filters.
      // The "vs benchmark · as of" line scrolls away under the pinned filters, like the search box.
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
  }, []);
  const [edges, setEdges] = useState({ scrolled: false, end: true });
  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const scrolled = el.scrollLeft > 2;
    const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2;
    setEdges((e) => (e.scrolled === scrolled && e.end === end ? e : { scrolled, end }));
  }, []);
  useEffect(() => {
    measure();
    const el = scroller.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure, visible.length]);

  const meta = result?.meta ?? null;
  const live = useLiveOver(demo, exchange, meta?.updatedAt);
  // RS days appear once the scan has written them (supabase/rs-days.sql).
  const [daysSeen, setDaysSeen] = useState(false);
  // Remembered, so a filter that leaves no stocks doesn't take the choice away.
  if (!daysSeen && result?.rows.some((r) => r.rsDays != null)) setDaysSeen(true);
  const hasDays = !weekly && (daysSeen || filters.ratings?.days != null);
  const available = COLUMNS.filter((c) => !PERIODS.some((r) => r.key === c.key) || (!weekly && (c.key !== "days" || hasDays)));
  // A period that's filtered on shows either way.
  const cols = useListColumns<RsCol>("rs", available, { sorted: sort?.key, onHide: () => setSort(null), must: weekly ? [] : PERIODS.filter((r) => filters.ratings?.[r.key] != null).map((r) => r.key) });
  const has = cols.on;
  const ratings = PERIODS.filter((r) => has.has(r.key));
  const periodKeys = available.filter((c) => PERIODS.some((r) => r.key === c.key)).map((c) => c.key);

  const header = (
    <thead className="results-head">
      <tr role="row">
        <th scope="col" role="columnheader">
          <span className="sr-only">RS line</span>
        </th>
        <th scope="col" role="columnheader">
          Stock
        </th>
        {has.has("ltp") && <th scope="col" role="columnheader" className="right"><LtpHead live={live} /></th>}
        {has.has("ts") && <SortHead label="Trend" sortKey="ts" sort={sort} onSort={onSort} className="right" title={dv ? "Trend Score of the DVRS line, −100 to +100" : "Trend Score, −100 to +100"} />}
        {has.has("ms") && <SortHead label="Mom." sortKey="ms" sort={sort} onSort={onSort} className="right" title={dv ? "Momentum Score of the DVRS line, −100 to +100" : "Momentum Score, (RSI − 50) × 2"} />}
        {has.has("m12") && <SortHead label="RS" sortKey="m12" sort={sort} onSort={onSort} className="right" title="RS Rating 1–99: price change vs the RS benchmark over 3, 6, 9 and 12 months (latest quarter counted twice), ranked against all stocks" />}
        {ratings.map((r) => (
          <SortHead key={r.key} label={r.label} sortKey={r.key} sort={sort} onSort={onSort} className="right" title={r.name} />
        ))}
        {has.has("tt") && <SortHead label="TT" sortKey="tt" sort={sort} onSort={onSort} className="center" title="Minervini Trend Template: above the 50, 150 and 200-day averages in that order, 200-day rising, 30%+ above the 52W low, within 25% of the 52W high, RS Rating 70+" />}
        {has.has("rsNh") && <SortHead label="RS NH" sortKey="rsNh" sort={sort} onSort={onSort} className="center" title="RS line at a new 52-week high" />}
        {has.has("rsBefore") && <SortHead label={<>RS &gt; P</>} sortKey="rsBefore" sort={sort} onSort={onSort} className="center" title="RS line new high before price" />}
        {has.has("bg") && <SortHead label="Background" sortKey="bg" sort={sort} onSort={onSort} title={dv ? "Bullish: the line is above a rising average" : "Trend background"} />}
        {has.has("day") && (
          <th
            scope="col"
            role="columnheader"
            className="right"
            title={`Stock % change / benchmark % change that ${timeframe === "W" ? "week" : "day"}`}
          >
            {timeframe === "W" ? "Week vs mkt" : "Day vs mkt"}
          </th>
        )}
        {has.has("high") && <SortHead label="52W High" sortKey="high" sort={sort} onSort={onSort} className="right" />}
        {has.has("ema") && <SortHead label="EMA order" sortKey="ema" sort={sort} onSort={onSort} />}
        {has.has("vol") && <SortHead label="Vol" sortKey="vol" sort={sort} onSort={onSort} className="right" />}
        {has.has("adr") && <SortHead label="ADR %" sortKey="adr" sort={sort} onSort={onSort} className="right" />}
        {has.has("rsi") && <SortHead label="RSI" sortKey="rsi" sort={sort} onSort={onSort} className="right" />}
        <th scope="col" role="columnheader" className="c-open-head">
          <span className="sr-only">Open chart</span>
        </th>
      </tr>
    </thead>
  );
  const rsFoot = (
    <p className="rs-foot">
      {dv ? (
        <>
          DVRS: the line is the stock against {meta?.benchmarkName ?? benchmarkName}, with its 21-{weekly ? "week" : "day"} average. BG means the line is above a rising
          average. The Trend and Momentum Scores are worked out from the line itself. Each condition shows on the session it happened. For study, not a recommendation.
        </>
      ) : (
        <>
      LuxRS: the RS line is the stock against {meta?.benchmarkName ?? benchmarkName}, adjusted by its distance from the 52-week high.
      Trend Score blends RSI, EMA trends, Bollinger position and the day&apos;s move against the benchmark. Each condition shows on the
      session it happened. For study, not a recommendation.
        </>
      )}
    </p>
  );
  const showTable = result !== undefined && !(!meta && result.rows.length === 0) && filtered.length > 0;

  return (
    <div className="rs">
      {themes.panel}
      {canShare && <ShareDialog request={sharing} onClose={closeShare} />}
      <div className="filters rs-filters" ref={filtersRef}>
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

        <div className="chips rs-chips" role="group" aria-label="RS filters" ref={chipsRef}>
          <ChipSelect name="RS indicator" title="Whose RS line the list reads: LuxRS or DVRS" options={RS_LINES} value={line} onChange={pickLine} />
          {onTimeframe && <TimeframeSelect value={timeframe} onChange={onTimeframe} />}
          <FilterPanel active={active} found={result ? filtered.length : undefined} onClear={clearAll}>
            <FilterGroup title="Scores">
              <FilterRow>
                <ScoreMenu
                  label="Trend Score"
                  short="TS"
                  options={TS_OPTIONS}
                  value={filters.ts}
                  onChange={(ts) => update(ts.mode === "any" ? { ts, flags: filters.flags.filter((f) => !TS_CROSSES.some(([c]) => c === f)) } : { ts })}
                  crosses={TS_CROSSES}
                  crossed={filters.flags}
                  onCross={toggleFlag}
                />
                <ScoreMenu label="Momentum Score" short="MS" options={MS_OPTIONS} value={filters.ms} onChange={(ms) => update({ ms })} />
                {!weekly && (
                  <RatingMenu
                    value={filters.ratings}
                    days={hasDays}
                    columns={periodKeys.every((k) => has.has(k))}
                    onColumns={(show) => cols.setMany(periodKeys, show)}
                    onChange={(r) => update({ ratings: r })}
                  />
                )}
              </FilterRow>
            </FilterGroup>
            <FilterGroup title={dv ? "DVRS line, on that day" : "RS line, on that day"}>
              {flagsOf(line)
                .filter(([flag]) => !TS_CROSSES.some(([c]) => c === flag))
                .map(([flag, label, hint]) => (
                  <FilterToggle key={flag} label={label} name={`${label} – ${hint.split(":")[0]}`} hint={hint} on={filters.flags.includes(flag)} onChange={() => toggleFlag(flag)} />
                ))}
            </FilterGroup>
            <FilterGroup title="Show only">
              {exchange === "NSE" && <FilterToggle label="FnO" name="FnO stocks only" hint="Has futures and options on NSE" on={fnoOnly} onChange={set(() => setFnoOnly((v) => !v))} />}
              <FilterToggle label="Stacked EMAs" hint="10 above 20 above 50 above 200" on={stackedOnly} onChange={set(() => setStackedOnly((v) => !v))} />
              <FilterToggle label="RSI 70+" hint="Closed above 70 for the first time that day" on={rsi70Only} onChange={set(() => setRsi70Only((v) => !v))} />
            </FilterGroup>
            {themes.ready && (
              <FilterGroup title="Narrow by">
                <FilterRow>{themes.filter(() => setLimit(PAGE))}</FilterRow>
              </FilterGroup>
            )}
          </FilterPanel>
          {view === "table" && cols.button}
          <ViewToggle view={view} onChange={setView} />
          <ActiveFilters active={active} />
          {!isDefault && (
            <button type="button" className="chip rs-clear" aria-label="Reset" title="Reset filters" onClick={reset}>
              <RotateCcw size={15} strokeWidth={2} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {error && (
        <p className="notice" role="alert">
          <Info size={15} strokeWidth={1.75} aria-hidden="true" />
          {error}
        </p>
      )}

      <div id="rs-results" aria-live="polite" aria-busy={loading}>
        {result === undefined ? (
          error ? null : (
            <TableLoader label="Loading RS readings" />
          )
        ) : !meta && result.rows.length === 0 ? (
          <div className="empty">
            <p>RS readings for {exchange} appear after the next scan.</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty">
            <p>No stocks match these filters.</p>
            {!isDefault || q ? (
              <button type="button" className="button" onClick={reset}>
                Reset filters
              </button>
            ) : null}
          </div>
        ) : view === "grid" ? (
          <>
            <MiniChartGrid rsBg={line} tf={timeframe === "W" ? "W" : "D"} label="RS charts" items={filtered.map((r) => ({ exchange: r.exchange, symbol: r.symbol, name: r.name }))} />
            <SiteFooter className="box-footer" />
          </>
        ) : (
          <div className={loading ? "table-frame rs-frame is-loading" : "table-frame rs-frame"} data-scrolled={edges.scrolled} data-end={edges.end}>
            <div className="table-scroll" data-wide={cols.wide} ref={scroller} onScroll={measure}>
              <table className="list" role="table" data-tab="rs" style={cols.style}>
                <caption className="sr-only">RS screener results, {filtered.length} rows over the last sessions</caption>
                {cols.cols}
                {header}
                <tbody>
                  {visible.map((row, i) => {
                    const newGroup = i === 0 || visible[i - 1].day !== row.day;
                    return (
                      <Fragment key={`${row.symbol}-${row.day}`}>
                        {newGroup && (
                          <tr className="group-row" role="row">
                            <th colSpan={cols.span} scope="colgroup" role="rowheader">
                              <span className="group-label">
                                <span className="stamp">{dayLabel(row.day, today, true)}</span>
                                <span className="group-count rs">
                                  {groupSizes.get(row.day)} {groupSizes.get(row.day) === 1 ? "stock" : "stocks"}
                                </span>
                                {canShare && (
                                  <button
                                    type="button"
                                    className="group-share"
                                    onClick={() => shareDay(row.day)}
                                    aria-label={`Share ${dayLabel(row.day, today, true)} as an image`}
                                  >
                                    <Share2 size={13} strokeWidth={2} aria-hidden="true" />
                                    Share
                                  </button>
                                )}
                              </span>
                            </th>
                          </tr>
                        )}
                        <RsRowView row={row} ltp={quoteOf(live, row.symbol)?.[0] ?? row.ltp} demo={demo} tag={themes.tag(row.symbol)} ratings={ratings} has={has} dv={dv} />
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
              <div ref={drawEnd} aria-hidden="true" />
              {/* After the last row, inside the table box: on phones nothing sits below the box, so the
                  page stops exactly where the box is pinned under the filters. */}
              <div className="box-tail">
                {result?.truncated && (
                  <p className="rs-note">
                    Showing the first {result.rows.length.toLocaleString("en-IN")} matches. Add a filter to narrow the list.
                  </p>
                )}
                {filtered.length > limit && (
                  <div className="more">
                    <button type="button" className="button" onClick={() => setLimit((l) => l + PAGE)}>
                      Show more ({filtered.length - limit} left)
                    </button>
                  </div>
                )}
                {rsFoot}
                <SiteFooter className="box-footer" />
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="rs-foot-page">{rsFoot}</div>
    </div>
  );
}

function RsRowView({ row, ltp, demo, tag, ratings, has, dv }: { dv: boolean; has: Set<RsCol>; row: RsRow; ltp: number | null; demo: boolean; tag: ReactNode; ratings: typeof RS_RATINGS }) {
  const rel = row.dayChange != null && row.marketChange != null ? row.dayChange - row.marketChange : null;
  return (
    <tr className="row" role="row" onClick={(e) => pickChart(e, row.exchange, row.symbol)}>
      <td role="cell" className="c-mark">
        {row.rsBefore ? (
          <span className="rs-mark before" title="RS line new high before price" />
        ) : row.rsNh ? (
          <span className="rs-mark" title="RS line new high" />
        ) : null}
      </td>
      <td role="cell" className="c-stock">
        <Link className="symbol" title={row.name} href={chartUrl(row.exchange, row.symbol)} prefetch={false} onClick={(e) => pickChart(e, row.exchange, row.symbol)}>
          {row.symbol}
        </Link>
        <WatchStar demo={demo} exchange={row.exchange} symbol={row.symbol} />
        <FlagTag exchange={row.exchange} symbol={row.symbol} />
        <StockSub tag={tag} />
      </td>
      {has.has("ltp") && (
        <td role="cell" className="c-close">
          {ltp == null ? "—" : `₹${price.format(ltp)}`}
        </td>
      )}
      {has.has("ts") && (
        <td role="cell" className={`c-num rs-score ${scoreTone(row.ts)}`}>
          {row.ts == null ? (
            "—"
          ) : (
            <>
              <span className="rs-sym" aria-hidden="true">
                {trendSymbol(row.ts)}
              </span>
              {score(row.ts)}
            </>
          )}
        </td>
      )}
      {has.has("ms") && (
        <td role="cell" className={`c-num rs-score ${scoreTone(row.ms)}`}>
          {row.ms == null ? "—" : score(row.ms)}
        </td>
      )}
      {has.has("m12") && (
        <td role="cell" className={`c-num rs-score ${row.rsRating == null ? "" : row.rsRating >= 80 ? "metric-hot" : ""}`}>
          {row.rsRating ?? "—"}
        </td>
      )}
      {ratings.map(({ key, steps }) => {
        const v = ratingOf(row, key);
        return (
          <td key={key} role="cell" className={`c-num rs-score ${v != null && v >= steps[1] ? "metric-hot" : ""}`}>
            {v == null ? "—" : key === "days" ? `${v}%` : v}
          </td>
        );
      })}
      {has.has("tt") && (
        <td role="cell" className="c-num center">
          <Tick on={Boolean(row.tt)} label="Passes the Trend Template" />
        </td>
      )}
      {has.has("rsNh") && (
        <td role="cell" className="c-num center">
          <Tick on={row.rsNh} label="RS line new high" />
        </td>
      )}
      {has.has("rsBefore") && (
        <td role="cell" className="c-num center">
          <Tick on={row.rsBefore} label="RS new high before price" />
        </td>
      )}
      {has.has("bg") && (
        <td role="cell">
          {row.bgStarted ? (
            <span className="rs-bg started" title="Bullish background started this session">
              Started
            </span>
          ) : row.bg ? (
            <span className="rs-bg" title={dv ? "Bullish background (the line is above a rising average)" : "Bullish background (Trend Score above 20)"}>
              Bullish
            </span>
          ) : (
            <span className="rs-dash">—</span>
          )}
          {row.strongBull && (
            <span className="rs-event strong" title="Trend Score crossed above 60">
              60↑
            </span>
          )}
          {row.lineUp && !row.strongBull && !row.trendUp && (
            <span className="rs-event" title="The line crossed above its average">
              Avg↑
            </span>
          )}
          {row.trendUp && !row.strongBull && (
            <span className="rs-event" title="Trend Score crossed above 0">
              0↑
            </span>
          )}
        </td>
      )}
      {has.has("day") && (
        <td role="cell" className={rel == null ? "c-num" : rel > 0 ? "c-num up" : rel < 0 ? "c-num down" : "c-num"}>
          {signedPct(row.dayChange)}
          <span className="rs-mkt"> / {signedPct(row.marketChange)}</span>
        </td>
      )}
      {has.has("high") && (
        <td role="cell" className="c-num">
          {row.fromHigh52 == null ? "—" : row.fromHigh52 > -0.05 ? "At high" : signedPct(row.fromHigh52)}
        </td>
      )}
      {has.has("ema") && (
        <td role="cell" className="c-ema">
          <EmaOrder order={row.emaOrder} />
        </td>
      )}
      {has.has("vol") && (
        <td role="cell" className={row.rvol != null && row.rvol >= 2 ? "c-vol metric-hot" : "c-vol"}>
          {row.rvol == null ? "—" : `${row.rvol.toFixed(1)}×`}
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
      <td role="cell" className="c-open">
        <ArrowUpRight size={16} strokeWidth={1.75} aria-hidden="true" />
      </td>
    </tr>
  );
}

function Tick({ on, label }: { on: boolean; label: string }) {
  return on ? (
    <span className="rs-tick" title={label}>
      <Check size={14} strokeWidth={2.75} aria-hidden="true" />
      <span className="sr-only">Yes</span>
    </span>
  ) : (
    <span className="rs-dash">
      <span aria-hidden="true">—</span>
      <span className="sr-only">No</span>
    </span>
  );
}

/** A filter chip's floating menu: under the chip, closed by a tap outside, Escape, or the page scrolling. */
function useChipPopover(width: number) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  const place = () => {
    const r = button.current?.getBoundingClientRect();
    if (!r) return;
    setPos({ top: r.bottom + 6, left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)) });
  };

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent) {
        if (e.key === "Escape") {
          setOpen(false);
          button.current?.focus();
        }
        return;
      }
      const t = e.target as Node;
      if (!menu.current?.contains(t) && !button.current?.contains(t)) setOpen(false);
    };
    const shut = () => setOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    window.addEventListener("resize", shut);
    // The chip row sliding the chip into view on a phone tap is not a page scroll; keep the menu open then.
    const scrolled = (e: Event) => {
      const t = e.target;
      if (t instanceof Element && t.contains(button.current)) return place();
      // Scrolling inside the menu itself.
      if (t instanceof Node && menu.current?.contains(t)) return;
      shut();
    };
    window.addEventListener("scroll", scrolled, true);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
      window.removeEventListener("resize", shut);
      window.removeEventListener("scroll", scrolled, true);
    };
  }, [open]);

  return { open, setOpen, pos, place, button, menu };
}

/** RS Rating per period and RS days, each "at least": e.g. 12M 80+ with 1M 90+. */
function RatingMenu({ value, days, columns, onColumns, onChange }: { value: RatingFilter | undefined; days: boolean; columns: boolean; onColumns: (on: boolean) => void; onChange: (f: RatingFilter | undefined) => void }) {
  const { open, setOpen, pos, place, button, menu } = useChipPopover(272);
  const on = cleanRatings(value) ?? {};
  const active = RS_RATINGS.filter((r) => on[r.key] != null).map((r) => `${r.label} ${on[r.key]}${r.key === "days" ? "%" : ""}+`);
  // Short on the chip, so the filters keep to one line; the full choice is in its tooltip.
  const text = active.length > 1 ? `Rating · ${active.length}` : active.length ? active[0] : "Rating";
  useEffect(() => {
    if (open) menu.current?.focus();
  }, [open, menu]);

  return (
    <>
      <button
        ref={button}
        type="button"
        className="chip chip-menu"
        data-active={active.length > 0}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${text} – RS Rating${active.length > 1 ? `: ${active.join(", ")}` : ""}`}
        title={active.length ? `RS Rating: ${active.join(", ")}` : "RS Rating by period"}
        onClick={() => {
          place();
          setOpen((o) => !o);
        }}
      >
        {text}
        <ChevronDown size={14} strokeWidth={2} aria-hidden="true" />
      </button>
      {open && (
        <div ref={menu} className="chip-popover rs-popover rs-ratings" role="dialog" tabIndex={-1} aria-label="RS Rating" style={{ top: pos.top, left: pos.left, width: 272, maxHeight: `calc(100dvh - ${Math.round(pos.top)}px - var(--menu-floor, 12px))` }}>
          <p className="rs-popover-title">At least</p>
          {RS_RATINGS.filter((r) => r.key !== "days" || days).map((r) => (
            <div key={r.key} className="rs-rating-row" role="group" aria-label={r.name}>
              <span title={r.name}>{r.label}</span>
              {[undefined, ...r.steps].map((n) => (
                <button key={n ?? "any"} type="button" aria-pressed={on[r.key] === n} onClick={() => onChange(cleanRatings({ ...on, [r.key]: n }))}>
                  {n == null ? "Any" : `${n}${r.key === "days" ? "%" : ""}`}
                </button>
              ))}
            </div>
          ))}
          <label className="rs-rating-cols">
            <input type="checkbox" checked={columns} onChange={(e) => onColumns(e.target.checked)} />
            Show as columns
          </label>
        </div>
      )}
    </>
  );
}

/** A Trend Score / Momentum Score chip with a small floating menu, like the screener's Channel chip. */
function ScoreMenu({
  label,
  short,
  options,
  value,
  onChange,
  crosses = [],
  crossed = [],
  onCross,
}: {
  label: string;
  short: string;
  options: [string, ScoreFilter][];
  value: ScoreFilter;
  onChange: (f: ScoreFilter) => void;
  /** Extra on / off choices ("Crossed above 0"); "Any" clears them too. */
  crosses?: [RsFlag, string, string][];
  crossed?: RsFlag[];
  onCross?: (f: RsFlag) => void;
}) {
  const width = crosses.length ? 192 : 168;
  const { open, setOpen, pos, place, button, menu } = useChipPopover(width);

  useEffect(() => {
    if (open) menu.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
  }, [open]);

  const pick = (f: ScoreFilter) => {
    onChange(f);
    setOpen(false);
    button.current?.focus();
  };

  const onMenuKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(menu.current?.querySelectorAll<HTMLElement>(".chip-option") ?? []);
    const i = items.indexOf(document.activeElement as HTMLElement);
    const go = (n: number) => {
      e.preventDefault();
      items[(n + items.length) % items.length]?.focus();
    };
    if (e.key === "ArrowDown") go(i + 1);
    else if (e.key === "ArrowUp") go(i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(items.length - 1);
    else if (e.key === "Tab") setOpen(false);
  };

  const brief = useInStrip();
  const marks = crosses.filter(([f]) => crossed.includes(f)).map(([, , mark]) => mark);
  const active = marks.length ? [scoreLabel(short, value) ?? short, ...marks].join(" ") : scoreLabel(short, value);
  const thresholds = options.filter(([, f]) => f.mode !== "between");
  const ranges = options.filter(([, f]) => f.mode === "between");

  return (
    <>
      <button
        ref={button}
        type="button"
        className="chip chip-menu"
        data-active={active !== null}
        aria-haspopup="menu"
        aria-expanded={open}
        // The visible text first (WCAG: what you see is part of what you can say), then the full name.
        aria-label={`${active ?? short} – ${label}`}
        onClick={() => {
          place();
          setOpen((o) => !o);
        }}
      >
        {active ?? (brief ? label.replace(" Score", "") : label)}
        <ChevronDown size={14} strokeWidth={2} aria-hidden="true" />
      </button>
      {open && (
        <div
          ref={menu}
          className="chip-popover rs-popover"
          role="menu"
          tabIndex={-1}
          aria-label={label}
          style={{ top: pos.top, left: pos.left, width, maxHeight: `calc(100dvh - ${Math.round(pos.top)}px - var(--menu-floor, 12px))` }}
          onKeyDown={onMenuKey}
        >
          <p className="rs-popover-title" aria-hidden="true">
            Threshold
          </p>
          {thresholds.map(([text, f]) => (
            <Option key={text} text={text} checked={sameFilter(f, value) && (f.mode !== "any" || !marks.length)} onPick={() => pick(f)} />
          ))}
          {crosses.length > 0 && (
            <p className="rs-popover-title" aria-hidden="true">
              That day
            </p>
          )}
          {crosses.map(([flag, text]) => (
            <Option
              key={flag}
              many
              text={text}
              checked={crossed.includes(flag)}
              onPick={() => {
                onCross?.(flag);
                setOpen(false);
                button.current?.focus();
              }}
            />
          ))}
          <p className="rs-popover-title" aria-hidden="true">
            Between
          </p>
          {ranges.map(([text, f]) => (
            <Option key={text} text={text} checked={sameFilter(f, value)} onPick={() => pick(f)} />
          ))}
        </div>
      )}
    </>
  );
}

function Option({ text, checked, onPick, many = false }: { text: string; checked: boolean; onPick: () => void; /** On / off by itself, not one of a set. */ many?: boolean }) {
  return (
    <button type="button" role={many ? "menuitemcheckbox" : "menuitemradio"} aria-checked={checked} className="chip-option" tabIndex={-1} onClick={onPick}>
      <span className="chip-option-label">{text}</span>
      {checked && <Check size={14} strokeWidth={2} aria-hidden="true" />}
    </button>
  );
}
