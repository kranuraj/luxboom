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
import { STATE_HINT, STATE_LABEL, type ThemeState } from "@/lib/themes";
import { fetchThemes } from "@/lib/themes-query";
import type { Exchange, Timeframe } from "@/lib/types";
import { useProgressive } from "@/lib/progressive";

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
  const [fnoOnly, setFnoOnly] = useKept("rt.fnoOnly", false);
  const [fnoSet, setFnoSet] = useState<Set<string> | null>(null);
  const [strongOnly, setStrongOnly] = useKept("rt.strongOnly", false);
  const [themeOf, setThemeOf] = useState<Map<string, { name: string; state: ThemeState }> | null>(null);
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

  // Theme tags: each stock's strongest theme, when the Themes tab is visible (NSE).
  useEffect(() => {
    if (!showThemes || exchange !== "NSE" || themeOf) return;
    fetchThemes(demo).then(
      (f) => {
        const m = new Map<string, { name: string; state: ThemeState; score: number }>();
        for (const t of f?.themes ?? [])
          for (const st of t.stocks) {
            const cur = m.get(st.symbol);
            if (!cur || t.score > cur.score) m.set(st.symbol, { name: t.name, state: t.state, score: t.score });
          }
        setThemeOf(m);
      },
      () => setThemeOf(new Map()),
    );
  }, [showThemes, exchange, demo, themeOf]);
  const tagsOn = exchange === "NSE" && themeOf != null && themeOf.size > 0;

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
        if (strongOnly && tagsOn) {
          const th = themeOf!.get(r.symbol);
          if (!th || (th.state !== "leading" && th.state !== "emerging")) return false;
        }
        return true;
      })
        // Tightest first, then the newest retest.
        .sort((a, b) =>
          sort
            ? // Sorted column: newest retest day first, then by the column within each day.
              (b.touchDate ?? "").localeCompare(a.touchDate ?? "") || byValue(rtValue(a, sort.key), rtValue(b, sort.key), sort.dir) || a.symbol.localeCompare(b.symbol)
            : (b.tight ?? -1) - (a.tight ?? -1) || (b.touchDate ?? "").localeCompare(a.touchDate ?? ""),
        ),
    [sort, rows, q, status, ema, insideOnly, tightOnly, dryOnly, squeezeOnly, stackedOnly, rsi70Only, fnoOnly, fnoSet, strongOnly, tagsOn, themeOf, exchange],
  );
  // The first screenful paints straight away; the rest a moment later (fast tab switches on phones).
  const [drawn, drawEnd] = useProgressive(limit, exchange + timeframe);
  const visible = filtered.slice(0, drawn);
  // The chart's next / previous follow this tab, with its filters and order.
  useEffect(() => publishList("RT", filtered.map((r) => ({ exchange, symbol: r.symbol }))), [filtered, exchange]);
  const filtersActive = q || status !== "all" || ema || insideOnly || tightOnly || dryOnly || squeezeOnly || stackedOnly || rsi70Only || fnoOnly || strongOnly;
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

  const chip = (on: boolean, label: string, onClick: () => void, _title?: string) => (
    <button
      type="button"
      className="chip"
      aria-pressed={on}
      onClick={() => {
        onClick();
        setLimit(PAGE);
      }}
    >
      {label}
    </button>
  );

  return (
    <div className="rt">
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
          <ViewToggle view={view} onChange={setView} />
          <ChipMenu
            label="Status"
            value={status}
            options={[
              ["all", "All"],
              ["retesting", "Retesting"],
              ["bounced", "Bounced"],
            ]}
            onChange={(v) => {
              setStatus(v);
              setLimit(PAGE);
            }}
          />
          <ChipMenu
            label="EMA"
            value={ema}
            options={[
              [0, "Any"],
              [10, "10 EMA"],
              [20, "20 EMA"],
            ]}
            onChange={(v) => {
              setEma(v);
              setLimit(PAGE);
            }}
          />
          {chip(tightOnly, "Tight", () => setTightOnly((v) => !v), `Tightness ${TIGHT_MIN}+ of 100: shrinking ranges, tight closes, squeeze, quiet volume`)}
          {chip(dryOnly, "Dry-up", () => setDryOnly((v) => !v), "Volume under 70% of its 20-day average, or the lowest in 10 sessions")}
          {chip(squeezeOnly, "Squeeze", () => setSqueezeOnly((v) => !v), "Bollinger Bands inside the Keltner Channel: volatility at a low")}
          {chip(insideOnly, "Inside", () => setInsideOnly((v) => !v), "Candles inside the breakout candle, or the latest candle inside the one before")}
          {chip(stackedOnly, "Stacked EMAs", () => setStackedOnly((v) => !v))}
          {chip(rsi70Only, "70+", () => setRsi70Only((v) => !v), "RSI (14) closed above 70 for the first time on the latest day")}
          {exchange === "NSE" && chip(fnoOnly, "FnO", () => setFnoOnly((v) => !v), "Only stocks with futures & options on NSE")}
          {tagsOn && chip(strongOnly, "Strong themes", () => setStrongOnly((v) => !v), "Only stocks whose strongest theme is Emerging or Leading")}
        </div>
      </div>

      <p className="rs-context">
        {canShare && filtered.length > 0 && (
          <button
            type="button"
            className="group-share"
            onClick={() => {
              const labels = [
                status === "retesting" ? "Retesting" : status === "bounced" ? "Bounced" : "",
                ema ? `${ema} EMA` : "",
                insideOnly ? "Inside" : "",
                stackedOnly ? "Stacked" : "",
                rsi70Only ? "70+" : "",
                fnoOnly ? "FnO" : "",
                strongOnly ? "Strong themes" : "",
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
            }}
            aria-label="Share the retests as an image"
          >
            <Share2 size={13} strokeWidth={2} aria-hidden="true" />
            Share
          </button>
        )}
      </p>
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
            <div className="table-scroll" ref={scroller} onScroll={measure}>
              <table className="list" role="table" data-tab="rt">
                <caption className="sr-only">Retests, {filtered.length} stocks</caption>
                <colgroup>
                  <col className="col-mark" />
                  <col className="col-stock" />
                  <col className="col-rt-status" />
                  <col className="col-date" />
                  <col className="col-ltp" />
                  <col className="col-rt-price" />
                  <col className="col-rt-stop" />
                  <col className="col-rt-from" />
                  <col className="col-rt-tight" />
                  <col className="col-rt-setup" />
                  <col className="col-ema" />
                  <col className="col-adr" />
                  <col className="col-rsi" />
                </colgroup>
                <thead className="results-head">
                  <tr role="row">
                    <th scope="col" role="columnheader">
                      <span className="sr-only">Status</span>
                    </th>
                    <th scope="col" role="columnheader">
                      Stock
                    </th>
                    <th scope="col" role="columnheader">
                      Retest
                    </th>
                    <th scope="col" role="columnheader" className="right">
                      Breakout
                    </th>
                    <th scope="col" role="columnheader" className="right">
                      <LtpHead live={live} />
                    </th>
                    <th scope="col" role="columnheader" className="right">
                      Trigger
                    </th>
                    <th scope="col" role="columnheader" className="right">
                      Stop
                    </th>
                    <th scope="col" role="columnheader" className="right">
                      From EMA
                    </th>
                    <SortHead label="Tight" sortKey="tight" sort={sort} onSort={onSort} />
                    <SortHead label="Setup" sortKey="setup" sort={sort} onSort={onSort} />
                    <SortHead label="EMA order" sortKey="ema" sort={sort} onSort={onSort} />
                    <SortHead label="ADR %" sortKey="adr" sort={sort} onSort={onSort} className="right" />
                    <SortHead label="RSI" sortKey="rsi" sort={sort} onSort={onSort} className="right" />
                  </tr>
                </thead>
                <tbody>
                  {visible.map((r) => {
                    const th = tagsOn ? themeOf!.get(r.symbol) : undefined;
                    return (
                      <tr key={r.id} className="row" role="row">
                        <td role="cell" className="c-mark">
                          <span className={`rt-mark ${r.status}`} title={r.status === "bounced" ? "Bounced" : "Retesting"} />
                        </td>
                        <td role="cell" className="c-stock">
                          <Link className="symbol" href={chartUrl(exchange, r.symbol, timeframe)} prefetch={false} onClick={(e) => pickChart(e, exchange, r.symbol, timeframe)}>
                            {r.symbol}
                          </Link>
                          <WatchStar demo={demo} exchange={exchange} symbol={r.symbol} />
                          {r.name !== r.symbol && (
                            <>
                              <span className="company">{r.name}</span>
                              <span className="company-short" title={r.name}>
                                {r.name.replace(/\s+(limited|ltd\.?)$/i, "")}
                              </span>
                            </>
                          )}
                          {th && (
                            <span className={`stock-theme-tag state-${th.state}`} title={`${STATE_LABEL[th.state]}: ${STATE_HINT[th.state]}`}>
                              {th.name}
                            </span>
                          )}
                        </td>
                        <td role="cell" className="c-rt-status">
                          <span className={`rt-pill ${r.status}`}>{r.status === "bounced" ? "Bounced" : "Retesting"}</span>
                          <span className="rt-ema">{r.ema} EMA</span>
                        </td>
                        <td role="cell" className="c-date">
                          <span className="stamp" title={r.touchDate ? `Retest ${shortDate(r.touchDate)}` : undefined}>
                            {dayLabel(r.breakoutDate, today)}
                          </span>
                        </td>
                        <td role="cell" className="c-close">
                          {ltp(r) == null ? "—" : `₹${price.format(ltp(r)!)}`}
                        </td>
                        <td role="cell" className="c-num">
                          {r.status === "bounced" ? <span className="quiet">—</span> : r.trigger == null ? "—" : price.format(r.trigger)}
                        </td>
                        <td role="cell" className="c-num">
                          {r.stop == null ? "—" : price.format(r.stop)}
                          {r.riskPct != null && <span className="rt-risk"> {signed(r.riskPct)}</span>}
                        </td>
                        <td role="cell" className="c-num">
                          {signed(r.ema === 20 ? r.dist20 : r.dist10)}
                        </td>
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
                        <td role="cell" className="c-ema">
                          <EmaOrder order={r.emaOrder} />
                        </td>
                        <td role="cell" className="c-num">
                          <AdrPill value={r.adrPct} />
                        </td>
                        <td role="cell" className="c-num">
                          <RsiPill value={r.rsi} />
                        </td>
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
