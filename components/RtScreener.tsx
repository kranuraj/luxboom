"use client";

import { WatchStar } from "@/components/WatchStar";

import Link from "next/link";
import { useKept, useKeptSearch } from "@/lib/kept";
import { chartUrl } from "@/lib/chart/url";
import { pickChart } from "@/components/ChartPicker";
import { AdrPill } from "@/components/AdrPill";
import { RsiPill } from "@/components/RsiPill";
import { Search, Share2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { publishList } from "@/lib/chart/list";
import { ActiveFilters, activeFilters, FilterGroup, FilterPanel, FilterRow, FilterToggle, type ListColumn, StockSub, useListColumns } from "@/components/ListTools";
import { ChipMenu } from "@/components/ChipMenu";
import { EmaOrder } from "@/components/EmaOrder";
import { ShareDialog, type ShareRequest } from "@/components/ShareDialog";
import { MiniChartGrid, useViewMode, ViewToggle } from "@/components/MiniChartGrid";
import { SiteFooter } from "@/components/SiteFooter";
import { TableLoader } from "@/components/TableLoader";
import { TimeframeSelect } from "@/components/TimeframeSelect";
import { dayLabel, shortDate } from "@/lib/dates";
import { isStacked } from "@/lib/ema";
import { byValue, emaScore, nextSort, type SortState } from "@/lib/sort";
import { SortHead } from "@/components/SortHead";
import { loadFno } from "@/lib/fno";
import { LtpHead } from "@/components/LtpHead";
import { useLiveOver } from "@/lib/live-prices";
import { quoteOf } from "@/lib/live-shared";
import { fetchRetests, TIGHT_MIN, type RtRow } from "@/lib/retest";
import { renderRtImage } from "@/lib/rt-share-image";
import { useThemeTags } from "@/components/useThemeTags";
import type { Exchange, Timeframe } from "@/lib/types";
import { useProgressive } from "@/lib/progressive";
import { FlagTag } from "@/components/FlagTag";

const PAGE = 150;
const price = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signed = (n: number | null, places = 2) => (n == null ? "—" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(places)}%`);


// Kept for the life of the browser tab, so switching tabs back is instant.
const memory = new Map<string, RtRow[]>();

type Props = {
  exchange: Exchange;
  today: string;
  demo: boolean;
  showThemes: boolean;
  /** Share images are for the admin, like the other tabs'. */
  canShare?: boolean;
  /** When the list was scanned (newer NSE prices are shown over it). */
  scannedAt?: string | null;
  timeframe?: Timeframe;
  onTimeframe?: (tf: Timeframe) => void;
};

/** RT tab: GD Breakouts whose price came back to the 10 / 20 EMA, and inside candles after the breakout. */
type RtSortKey = "tight" | "setup" | "ema" | "adr" | "rsi";

const COLUMNS: ListColumn<RtCol>[] = [
  { key: "status", label: "Retest", hint: "Retesting or bounced, and at which EMA", w: 100, pw: 88, usual: true, phone: true },
  { key: "breakout", label: "Breakout", hint: "The day it broke out", w: 84, pw: 62 },
  { key: "ltp", label: "LTP", hint: "Last price", w: 90, pw: 74, usual: true, phone: true },
  { key: "trigger", label: "Trigger", hint: "The price that confirms the bounce", w: 84, pw: 66, usual: true },
  { key: "stop", label: "Stop", hint: "And its distance from the price", w: 132, pw: 92, usual: true },
  { key: "from", label: "From EMA", hint: "Distance from the EMA it came back to", w: 84, pw: 66 },
  { key: "tight", label: "Tight", hint: "Tightness, 0 to 100", w: 92, pw: 60, usual: true },
  { key: "setup", label: "Setup", hint: "Inside candles, narrow range, squeeze, dry volume, pocket pivot", w: 156, pw: 128, usual: true },
  { key: "ema", label: "EMA order", hint: "10, 20, 50 and 200, highest first; green when stacked", w: 142, pw: 122 },
  { key: "adr", label: "ADR %", hint: "Average daily range", w: 80, pw: 70 },
  { key: "rsi", label: "RSI", hint: "14-period RSI", w: 72, pw: 46 },
];
type RtCol = RtSortKey | "status" | "breakout" | "ltp" | "trigger" | "stop" | "from";

function rtValue(r: RtRow, key: RtSortKey): number | null {
  if (key === "tight") return r.tight;
  if (key === "setup") return r.insideCount + [r.insideBar, r.nr7, r.squeeze, r.dryUp, r.pocketPivot].filter(Boolean).length;
  if (key === "ema") return r.emaOrder.length ? emaScore(r.emaOrder) : null;
  if (key === "adr") return r.adrPct;
  return r.rsi;
}

export function RtScreener({ exchange, today, demo, showThemes, canShare = false, scannedAt = null, timeframe = "D", onTimeframe }: Props) {
  const live = useLiveOver(demo, exchange, scannedAt);
  const ltp = (r: RtRow) => quoteOf(live, r.symbol)?.[0] ?? r.close;
  const [sharing, setSharing] = useState<ShareRequest | null>(null);
  const closeShare = useCallback(() => setSharing(null), []);
  const key = `${exchange}|${timeframe}`;
  const [rows, setRows] = useState<RtRow[] | undefined>(() => memory.get(key));
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useKeptSearch("rt.query");
  const [view, setView] = useViewMode();
  const [status, setStatus] = useKept<"all" | "retesting" | "bounced">("rt.status", "all");
  const [ema, setEma] = useKept<0 | 10 | 20>("rt.ema", 0);
  const [insideOnly, setInsideOnly] = useKept("rt.insideOnly", false);
  const [tightOnly, setTightOnly] = useKept("rt.tightOnly", false);
  const [dryOnly, setDryOnly] = useKept("rt.dryOnly", false);
  const [squeezeOnly, setSqueezeOnly] = useKept("rt.squeezeOnly", false);
  const [stackedOnly, setStackedOnly] = useKept("rt.stackedOnly", false);
  const [rsi70Only, setRsi70Only] = useKept("rt.rsi70Only", false);
  const [sort, setSort] = useKept<SortState<RtSortKey>>("rt.sort", null);
  const onSort = (key: RtSortKey) => setSort((cur) => nextSort(cur, key));
  const cols = useListColumns<RtCol>("rt", COLUMNS, { sorted: sort?.key, onHide: () => setSort(null), open: false });
  const has = cols.on;
  const [fnoOnly, setFnoOnly] = useKept("rt.fnoOnly", false);
  const [fnoSet, setFnoSet] = useState<Set<string> | null>(null);
  const [strongOnly, setStrongOnly] = useKept("rt.strongOnly", false);
  const [limit, setLimit] = useKept("rt.limit", PAGE, { share: false });

  useEffect(() => {
    let live = true;
    setError(null);
    setRows(memory.get(key));
    fetchRetests(exchange, timeframe, demo).then(
      (r) => {
        memory.set(key, r);
        if (live) setRows(r);
      },
      () => live && setError("Couldn't load the retests. They appear after the next scan."),
    );
    return () => {
      live = false;
    };
  }, [key, exchange, timeframe, demo]);

  useEffect(() => {
    if (fnoOnly && exchange === "NSE") loadFno(demo).then(setFnoSet, () => setFnoSet(new Set()));
  }, [fnoOnly, exchange, demo]);

  const themes = useThemeTags({ demo, on: showThemes && exchange === "NSE", keep: "rt" });
  const { passes: inThemes, strong: strongTheme, ready: tagsOn } = themes;

  const q = query.trim().toUpperCase();
  const filtered = useMemo(
    () =>
      (rows ?? []).filter((r) => {
        if (q && !r.symbol.includes(q) && !r.name.toUpperCase().includes(q)) return false;
        if (status !== "all" && r.status !== status) return false;
        if (ema && r.ema !== ema) return false;
        if (insideOnly && !(r.insideCount > 0 || r.insideBar)) return false;
        if (tightOnly && (r.tight ?? 0) < TIGHT_MIN) return false;
        if (dryOnly && !r.dryUp) return false;
        if (squeezeOnly && !r.squeeze) return false;
        if (stackedOnly && !isStacked(r.emaOrder)) return false;
        if (rsi70Only && !r.rsi70) return false;
        if (fnoOnly && exchange === "NSE" && !fnoSet?.has(r.symbol)) return false;
        if (strongOnly && tagsOn && !strongTheme(r.symbol)) return false;
        if (!inThemes(r.symbol)) return false;
        return true;
      })
        // Tightest first, then the newest retest.
        .sort((a, b) =>
          sort
            ? // Sorted column: newest retest day first, then by the column within each day.
              (b.touchDate ?? "").localeCompare(a.touchDate ?? "") || byValue(rtValue(a, sort.key), rtValue(b, sort.key), sort.dir) || a.symbol.localeCompare(b.symbol)
            : (b.tight ?? -1) - (a.tight ?? -1) || (b.touchDate ?? "").localeCompare(a.touchDate ?? ""),
        ),
    [sort, rows, q, status, ema, insideOnly, tightOnly, dryOnly, squeezeOnly, stackedOnly, rsi70Only, fnoOnly, fnoSet, strongOnly, tagsOn, strongTheme, inThemes, exchange],
  );
  // The first screenful paints straight away; the rest a moment later (fast tab switches on phones).
  const [drawn, drawEnd] = useProgressive(limit, exchange + timeframe);
  const visible = filtered.slice(0, drawn);
  // The chart's next / previous follow this tab, with its filters and order.
  useEffect(() => publishList("RT", filtered.map((r) => ({ exchange, symbol: r.symbol }))), [filtered, exchange]);
  const filtersActive = q || status !== "all" || ema || insideOnly || tightOnly || dryOnly || squeezeOnly || stackedOnly || rsi70Only || fnoOnly || strongOnly || themes.picked;
  const clear = () => {
    setQuery("");
    setStatus("all");
    setEma(0);
    setInsideOnly(false);
    setTightOnly(false);
    setDryOnly(false);
    setSqueezeOnly(false);
    setStackedOnly(false);
    setRsi70Only(false);
    setFnoOnly(false);
    setStrongOnly(false);
    themes.clear();
  };

  // Sideways-scroll edges, and the phone layout (pinned filters, table box below them), as in the screener.
  const scroller = useRef<HTMLDivElement>(null);
  const filtersRef = useRef<HTMLDivElement>(null);
  const chipsRef = useRef<HTMLDivElement>(null);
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
  }, [measure, visible.length]);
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

  const set = (change: () => void) => () => {
    change();
    setLimit(PAGE);
  };
  // The filters in use, beside the Filters button: a tap takes one off.
  const active = activeFilters([
    [status !== "all", status === "bounced" ? "Bounced" : "Retesting", set(() => setStatus("all"))],
    [ema, `${ema} EMA`, set(() => setEma(0))],
    [tightOnly, "Tight", set(() => setTightOnly(false))],
    [dryOnly, "Dry-up", set(() => setDryOnly(false))],
    [squeezeOnly, "Squeeze", set(() => setSqueezeOnly(false))],
    [insideOnly, "Inside", set(() => setInsideOnly(false))],
    [stackedOnly, "Stacked EMAs", set(() => setStackedOnly(false))],
    [rsi70Only, "RSI 70+", set(() => setRsi70Only(false))],
    [fnoOnly && exchange === "NSE", "FnO", set(() => setFnoOnly(false))],
    [strongOnly && tagsOn, "Strong themes", set(() => setStrongOnly(false))],
    [themes.picked, themes.label, set(themes.clear)],
  ]);

  const share = () => {
    const labels = [
      status === "retesting" ? "Retesting" : status === "bounced" ? "Bounced" : "",
      ema ? `${ema} EMA` : "",
      insideOnly ? "Inside" : "",
      stackedOnly ? "Stacked" : "",
      rsi70Only ? "70+" : "",
      fnoOnly ? "FnO" : "",
      strongOnly ? "Strong themes" : "",
      themes.label,
    ].filter(Boolean);
    const shown = filtered;
    setSharing({
      type: "rt",
      date: today,
      exchange,
      stocks: [],
      fileName: `luxboom-rt-${timeframe === "W" ? "weekly" : "daily"}-${today}.png`,
      alt: `RT retests, ${exchange}, as of ${shortDate(today)}`,
      render: () =>
        renderRtImage({ rows: shown, exchange, timeframeLabel: timeframe === "W" ? "Weekly" : "Daily", filterLabel: labels.join(" · "), asOf: today }),
    });
  };

  return (
    <div className="rt">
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
        <div className="chips" role="group" aria-label="RT filters" ref={chipsRef}>
          {onTimeframe && <TimeframeSelect value={timeframe} onChange={onTimeframe} />}
          <FilterPanel active={active} found={rows ? filtered.length : undefined} onClear={set(clear)}>
            <FilterGroup title="Retest">
              <FilterRow>
                <ChipMenu
                  label="Status"
                  value={status}
                  options={[
                    ["all", "All"],
                    ["retesting", "Retesting"],
                    ["bounced", "Bounced"],
                  ]}
                  onChange={(v) => set(() => setStatus(v))()}
                />
                <ChipMenu
                  label="EMA"
                  value={ema}
                  options={[
                    [0, "Any"],
                    [10, "10 EMA"],
                    [20, "20 EMA"],
                  ]}
                  onChange={(v) => set(() => setEma(v))()}
                />
              </FilterRow>
            </FilterGroup>
            <FilterGroup title="Setup">
              <FilterToggle label="Tight" hint={`Tightness of ${TIGHT_MIN} or more out of 100`} on={tightOnly} onChange={set(() => setTightOnly((v) => !v))} />
              <FilterToggle label="Dry-up" hint="Volume under 70% of its 20-day average, or the lowest in 10 sessions" on={dryOnly} onChange={set(() => setDryOnly((v) => !v))} />
              <FilterToggle label="Squeeze" hint="Price swings at a low" on={squeezeOnly} onChange={set(() => setSqueezeOnly((v) => !v))} />
              <FilterToggle label="Inside" hint="Candles inside the breakout candle, or inside the one before" on={insideOnly} onChange={set(() => setInsideOnly((v) => !v))} />
            </FilterGroup>
            <FilterGroup title="Show only">
              <FilterToggle label="Stacked EMAs" hint="10 above 20 above 50 above 200" on={stackedOnly} onChange={set(() => setStackedOnly((v) => !v))} />
              <FilterToggle label="RSI 70+" hint="Closed above 70 for the first time on the latest day" on={rsi70Only} onChange={set(() => setRsi70Only((v) => !v))} />
              {exchange === "NSE" && <FilterToggle label="FnO" hint="Has futures and options on NSE" on={fnoOnly} onChange={set(() => setFnoOnly((v) => !v))} />}
              {tagsOn && <FilterToggle label="Strong themes" hint="Its strongest theme is Emerging or Leading" on={strongOnly} onChange={set(() => setStrongOnly((v) => !v))} />}
            </FilterGroup>
            {tagsOn && (
              <FilterGroup title="Narrow by">
                <FilterRow>{themes.filter(() => setLimit(PAGE))}</FilterRow>
              </FilterGroup>
            )}
          </FilterPanel>
          {view === "table" && cols.button}
          <ViewToggle view={view} onChange={setView} />
          {canShare && filtered.length > 0 && (
            <button type="button" className="chip" onClick={share} aria-label="Share the retests as an image" title="Share as an image">
              <Share2 size={14} strokeWidth={2} aria-hidden="true" />
              <span className="lt-word">Share</span>
            </button>
          )}
          <ActiveFilters active={active} />
        </div>
      </div>

      {canShare && <ShareDialog request={sharing} onClose={closeShare} />}

      <div id="rt-results" aria-live="polite">
        {error && !rows ? (
          <p className="notice" role="alert">
            {error}
          </p>
        ) : rows === undefined ? (
          <TableLoader label="Loading retests" />
        ) : filtered.length === 0 ? (
          <div className="empty">
            <p>{filtersActive ? "No stocks match these filters." : `No retests right now.`}</p>
            {filtersActive && (
              <button type="button" className="button" onClick={clear}>
                Clear filters
              </button>
            )}
          </div>
        ) : view === "grid" ? (
          <>
            <MiniChartGrid tf={timeframe === "W" ? "W" : "D"} label="Retest charts" items={filtered.map((r) => ({ exchange, symbol: r.symbol, name: r.name }))} />
            <SiteFooter className="box-footer" />
          </>
        ) : (
          <div className="table-frame" data-scrolled={edges.scrolled} data-end={edges.end}>
            <div className="table-scroll" data-wide={cols.wide} ref={scroller} onScroll={measure}>
              <table className="list" role="table" data-tab="rt" style={cols.style}>
                <caption className="sr-only">Retests, {filtered.length} stocks</caption>
                {cols.cols}
                <thead className="results-head">
                  <tr role="row">
                    <th scope="col" role="columnheader">
                      <span className="sr-only">Status</span>
                    </th>
                    <th scope="col" role="columnheader">
                      Stock
                    </th>
                    {has.has("status") && <th scope="col" role="columnheader">Retest</th>}
                    {has.has("breakout") && <th scope="col" role="columnheader" className="right">Breakout</th>}
                    {has.has("ltp") && <th scope="col" role="columnheader" className="right"><LtpHead live={live} /></th>}
                    {has.has("trigger") && <th scope="col" role="columnheader" className="right">Trigger</th>}
                    {has.has("stop") && <th scope="col" role="columnheader" className="right">Stop</th>}
                    {has.has("from") && <th scope="col" role="columnheader" className="right">From EMA</th>}
                    {has.has("tight") && <SortHead label="Tight" sortKey="tight" sort={sort} onSort={onSort} />}
                    {has.has("setup") && <SortHead label="Setup" sortKey="setup" sort={sort} onSort={onSort} />}
                    {has.has("ema") && <SortHead label="EMA order" sortKey="ema" sort={sort} onSort={onSort} />}
                    {has.has("adr") && <SortHead label="ADR %" sortKey="adr" sort={sort} onSort={onSort} className="right" />}
                    {has.has("rsi") && <SortHead label="RSI" sortKey="rsi" sort={sort} onSort={onSort} className="right" />}
                  </tr>
                </thead>
                <tbody>
                  {visible.map((r) => {
                    return (
                      <tr key={r.id} className="row" role="row" onClick={(e) => pickChart(e, exchange, r.symbol, timeframe)}>
                        <td role="cell" className="c-mark">
                          <span className={`rt-mark ${r.status}`} title={r.status === "bounced" ? "Bounced" : "Retesting"} />
                        </td>
                        <td role="cell" className="c-stock">
                          <Link className="symbol" title={r.name} href={chartUrl(exchange, r.symbol, timeframe)} prefetch={false} onClick={(e) => pickChart(e, exchange, r.symbol, timeframe)}>
                            {r.symbol}
                          </Link>
                          <WatchStar demo={demo} exchange={exchange} symbol={r.symbol} />
                          <FlagTag exchange={exchange} symbol={r.symbol} />
                          <StockSub tag={themes.tag(r.symbol)} />
                        </td>
                        {has.has("status") && (
                          <td role="cell" className="c-rt-status">
                            <span className={`rt-pill ${r.status}`}>{r.status === "bounced" ? "Bounced" : "Retesting"}</span>
                            <span className="rt-ema">{r.ema} EMA</span>
                          </td>
                        )}
                        {has.has("breakout") && (
                          <td role="cell" className="c-date">
                            <span className="stamp" title={r.touchDate ? `Retest ${shortDate(r.touchDate)}` : undefined}>
                              {dayLabel(r.breakoutDate, today)}
                            </span>
                          </td>
                        )}
                        {has.has("ltp") && (
                          <td role="cell" className="c-close">
                            {ltp(r) == null ? "—" : `₹${price.format(ltp(r)!)}`}
                          </td>
                        )}
                        {has.has("trigger") && (
                          <td role="cell" className="c-num">
                            {r.status === "bounced" ? <span className="quiet">—</span> : r.trigger == null ? "—" : price.format(r.trigger)}
                          </td>
                        )}
                        {has.has("stop") && (
                          <td role="cell" className="c-num">
                            {r.stop == null ? "—" : price.format(r.stop)}
                            {r.riskPct != null && <span className="rt-risk"> {signed(r.riskPct)}</span>}
                          </td>
                        )}
                        {has.has("from") && (
                          <td role="cell" className="c-num">
                            {signed(r.ema === 20 ? r.dist20 : r.dist10)}
                          </td>
                        )}
                        {has.has("tight") && (
                          <td role="cell" className="c-rt-tight">
                            {r.tight == null ? (
                              <span className="quiet">—</span>
                            ) : (
                              <span
                                className={r.tight >= TIGHT_MIN ? "rt-tight hot" : "rt-tight"}
                              >
                                <span className="rt-tight-bar" aria-hidden="true">
                                  <span style={{ width: `${r.tight}%` }} />
                                </span>
                                {r.tight}
                              </span>
                            )}
                          </td>
                        )}
                        {has.has("setup") && (
                          <td role="cell" className="c-rt-setup">
                            <span className="rt-tags">
                              {r.insideCount > 0 && <span className="rt-inside">×{r.insideCount}</span>}
                              {r.insideBar && <span className="rt-inside ib">IB</span>}
                              {r.nr7 && <span className="rt-tag">NR7</span>}
                              {r.squeeze && <span className="rt-tag">SQZ</span>}
                              {r.dryUp && <span className="rt-tag dry">DRY</span>}
                              {r.pocketPivot && <span className="rt-tag pp">PP</span>}
                              {!r.insideCount && !r.insideBar && !r.nr7 && !r.squeeze && !r.dryUp && !r.pocketPivot && <span className="quiet">—</span>}
                            </span>
                          </td>
                        )}
                        {has.has("ema") && (
                          <td role="cell" className="c-ema">
                            <EmaOrder order={r.emaOrder} />
                          </td>
                        )}
                        {has.has("adr") && (
                          <td role="cell" className="c-num">
                            <AdrPill value={r.adrPct} />
                          </td>
                        )}
                        {has.has("rsi") && (
                          <td role="cell" className="c-num">
                            <RsiPill value={r.rsi} />
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div ref={drawEnd} aria-hidden="true" />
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
    </div>
  );
}
