"use client";

import { ArrowDown, ArrowUp, ArrowUpRight, ChevronDown, Search, Share2 } from "lucide-react";
import { Fragment, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { EmaOrder } from "@/components/EmaOrder";
import { DiamondMark } from "@/components/Marks";
import { ShareDialog, type ShareRequest } from "@/components/ShareDialog";
import { addDays, dayLabel, daysBetween, shortDate } from "@/lib/dates";
import { isStacked } from "@/lib/ema";
import type { SignalRow, SignalType } from "@/lib/types";

type SortKey = "date" | "dotDate" | "symbol" | "days" | "close" | "rvol" | "delta" | "adr" | "rsi";
type Range = "all" | "session" | "week";
/** Deviation channel zones from the indicator: 3 sits just under the middle line, 4 is the bottom zone. */
type Zone = "any" | "4" | "3" | "34";

const ZONES: [Zone, string][] = [
  ["any", "Any channel"],
  ["4", "Channel 4 (bottom)"],
  ["3", "Channel 3"],
  ["34", "Channel 3 or 4"],
];

/** Whether a signal's close sat in the chosen zone: 0 to −1 deviations is zone 3, −1 to −2 zone 4. */
function inZone(dev: number | null, zone: Zone) {
  if (zone === "any") return true;
  if (dev == null) return false;
  const low = zone === "3" ? -1 : -2;
  const high = zone === "4" ? -1 : 0;
  return dev >= low && dev < high;
}

const PAGE = 150;
// Stocks listed within this many days count as recent IPOs.
const IPO_DAYS = 182;
const price = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });

/** Phone label for a company: drops the trailing "Limited" and keeps at most 20 characters. */
function shortName(name: string) {
  const n = name.replace(/\s+(limited|ltd\.?)$/i, "").trim();
  return n.length > 20 ? `${n.slice(0, 19).trimEnd()}…` : n;
}

/** Move from the green dot day's close to the latest close, in %. */
function delta(row: SignalRow) {
  return row.dotClose ? ((row.close - row.dotClose) / row.dotClose) * 100 : null;
}

/** Sorts numbers with missing values always last. */
function byNumber(x: number | null, y: number | null, dir: number) {
  if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1;
  return (x - y) * dir;
}

const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(1)}%`;

function tvUrl(row: SignalRow) {
  return `https://www.tradingview.com/chart/?symbol=${encodeURIComponent(`${row.exchange}:${row.symbol}`)}`;
}

type Props = {
  rows: SignalRow[];
  today: string;
  session: string | null;
  lookbackDays: number;
  /** Admins can turn a day's list into a share image. */
  canShare: boolean;
};

export function Screener({ rows, today, session, lookbackDays, canShare }: Props) {
  const [tab, setTab] = useState<SignalType>("dot");
  const [query, setQuery] = useState("");
  const [stackedOnly, setStackedOnly] = useState(false);
  const [ipoOnly, setIpoOnly] = useState(false);
  const [zone, setZone] = useState<Zone>("any");
  const [range, setRange] = useState<Range>("all");
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "date", dir: "desc" });
  const [limit, setLimit] = useState(PAGE);
  const [sharing, setSharing] = useState<ShareRequest | null>(null);
  const closeShare = useCallback(() => setSharing(null), []);
  const q = useDeferredValue(query.trim().toUpperCase());

  // On phones the table scrolls sideways; these flags draw the edge shadow and the "more" fade.
  const scroller = useRef<HTMLDivElement>(null);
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
      if (ipoOnly && !(r.listedOn && r.listedOn >= ipoSince)) return false;
      if (!inZone(r.channelDev, zone)) return false;
      if (range === "session" && r.date !== session) return false;
      if (range === "week" && r.date < weekStart) return false;
      if (q && !r.symbol.includes(q) && !r.name.toUpperCase().includes(q)) return false;
      return true;
    });

    const dir = sort.dir === "asc" ? 1 : -1;
    const by: Record<SortKey, (a: SignalRow, b: SignalRow) => number> = {
      date: (a, b) => (a.date === b.date ? a.symbol.localeCompare(b.symbol) : a.date < b.date ? -dir : dir),
      dotDate: (a, b) => {
        const x = a.dotDate ?? "", y = b.dotDate ?? "";
        return x === y ? a.symbol.localeCompare(b.symbol) : x < y ? -dir : dir;
      },
      days: (a, b) => (a.date === b.date ? a.symbol.localeCompare(b.symbol) : a.date < b.date ? dir : -dir),
      symbol: (a, b) => a.symbol.localeCompare(b.symbol) * dir,
      close: (a, b) => (a.close - b.close) * dir,
      rvol: (a, b) => (a.rvol - b.rvol) * dir,
      delta: (a, b) => byNumber(delta(a), delta(b), dir),
      adr: (a, b) => byNumber(a.adrPct, b.adrPct, dir),
      rsi: (a, b) => byNumber(a.rsi, b.rsi, dir),
    };
    return list.sort(by[sort.key]);
  }, [rows, tab, stackedOnly, ipoOnly, zone, range, q, sort, session, today]);

  const visible = filtered.slice(0, limit);

  useEffect(() => {
    measure();
    const el = scroller.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure, tab, visible.length]);
  const grouped = sort.key === "date" || sort.key === "days";
  const groupSizes = useMemo(() => {
    const m = new Map<string, number>();
    filtered.forEach((r) => m.set(r.date, (m.get(r.date) ?? 0) + 1));
    return m;
  }, [filtered]);

  const filtersActive = stackedOnly || ipoOnly || zone !== "any" || range !== "all" || q.length > 0;
  const ipoSince = addDays(today, -IPO_DAYS);

  // The day's stocks as currently filtered, for the share image (A–Z, all of them, not just the shown page).
  const shareDay = (date: string, exchange: SignalRow["exchange"]) =>
    setSharing({
      type: tab,
      date,
      exchange,
      stocks: filtered
        .filter((r) => r.date === date)
        .sort((a, b) => a.symbol.localeCompare(b.symbol))
        .map((r) => ({ symbol: r.symbol, ipo: Boolean(r.listedOn && r.listedOn >= ipoSince), shade: r.shade })),
    });

  const toggleSort = (key: SortKey) => {
    setLimit(PAGE);
    setSort((s) =>
      s.key === key
        ? { key, dir: s.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "symbol" || key === "days" ? "asc" : "desc" },
    );
  };

  const clearFilters = () => {
    setQuery("");
    setStackedOnly(false);
    setIpoOnly(false);
    setZone("any");
    setRange("all");
    setLimit(PAGE);
  };

  const sessionChip = session ? (session === today ? "Today" : shortDate(session)) : "Latest";

  const SortHead = ({ k, label, right }: { k: SortKey; label: string; right?: boolean }) => {
    const active = sort.key === k;
    return (
      <th
        className={right ? "right" : undefined}
        aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
        scope="col"
        role="columnheader"
      >
        <button type="button" className="sort" data-active={active} onClick={() => toggleSort(k)}>
          {label}
          {active && (sort.dir === "asc" ? <ArrowUp size={13} aria-hidden="true" /> : <ArrowDown size={13} aria-hidden="true" />)}
        </button>
      </th>
    );
  };

  return (
    <>
      <div className="tabs" role="tablist" aria-label="Signal">
        <button
          type="button"
          role="tab"
          className="tab"
          aria-selected={tab === "dot"}
          aria-controls="results"
          onClick={() => {
            setTab("dot");
            setLimit(PAGE);
          }}
        >
          <span className="mark-dot dark" aria-hidden="true" />
          Green Dot
        </button>
        <button
          type="button"
          role="tab"
          className="tab"
          aria-selected={tab === "breakout"}
          aria-controls="results"
          onClick={() => {
            setTab("breakout");
            setLimit(PAGE);
          }}
        >
          <DiamondMark size={11} />
          Purple Diamond
        </button>
      </div>

      <div className="filters">
        <label className="search">
          <span className="sr-only">Search stocks</span>
          <Search size={17} strokeWidth={1.75} aria-hidden="true" />
          <input
            type="search"
            inputMode="search"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="Search symbol or company"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(PAGE);
            }}
          />
        </label>

        <div className="chips" role="group" aria-label="Filters">
          <button
            type="button"
            className="chip"
            aria-pressed={stackedOnly}
            onClick={() => {
              setStackedOnly((v) => !v);
              setLimit(PAGE);
            }}
          >
            Stacked EMAs
          </button>
          <button
            type="button"
            className="chip"
            aria-pressed={ipoOnly}
            title="Stocks listed on the exchange in the last 6 months"
            onClick={() => {
              setIpoOnly((v) => !v);
              setLimit(PAGE);
            }}
          >
            Recent IPOs
          </button>
          <label className={zone === "any" ? "chip chip-select" : "chip chip-select active"} title="Where the signal day's close sat in the indicator's deviation channel">
            <span className="sr-only">Deviation channel</span>
            <select
              value={zone}
              onChange={(e) => {
                setZone(e.target.value as Zone);
                setLimit(PAGE);
              }}
            >
              {ZONES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <ChevronDown size={14} strokeWidth={2} aria-hidden="true" />
          </label>
          <span className="chip-sep" aria-hidden="true" />
          {(
            [
              ["all", `${lookbackDays} days`],
              ["week", "This week"],
              ["session", sessionChip],
            ] as [Range, string][]
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              className="chip"
              aria-pressed={range === value}
              onClick={() => {
                setRange(value);
                setLimit(PAGE);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div id="results" role="tabpanel" aria-live="polite">
        {filtered.length === 0 ? (
          <div className="empty">
            <p>
              {filtersActive
                ? "No stocks match these filters."
                : tab === "dot"
                  ? `No green dots in the last ${lookbackDays} days.`
                  : `No purple diamonds in the last ${lookbackDays} days.`}
            </p>
            {filtersActive && (
              <button type="button" className="button" onClick={clearFilters}>
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <div className="table-frame" data-scrolled={edges.scrolled} data-end={edges.end}>
            <div className="table-scroll" ref={scroller} onScroll={measure}>
              <table className="list" role="table">
                <caption className="sr-only">
                  {tab === "dot" ? "Green Dot stocks" : "Purple Diamond stocks"}, {filtered.length} results
                </caption>
                <thead className="results-head">
                  <tr role="row">
                    <th scope="col" role="columnheader">
                      <span className="sr-only">Signal</span>
                    </th>
                    <SortHead k="symbol" label="Stock" />
                    {tab === "breakout" && <SortHead k="dotDate" label="Green dot" />}
                    <SortHead k="date" label={tab === "dot" ? "Green dot" : "Breakout"} />
                    {tab === "dot" ? <SortHead k="days" label="Days" right /> : <SortHead k="close" label="LTP" right />}
                    <th scope="col" role="columnheader">
                      EMA order
                    </th>
                    {tab === "dot" && <SortHead k="close" label="Close" right />}
                    <SortHead k="rvol" label="Volume" right />
                    {tab === "breakout" && (
                      <>
                        <SortHead k="delta" label="Δ" right />
                        <SortHead k="adr" label="ADR %" right />
                        <SortHead k="rsi" label="RSI" right />
                      </>
                    )}
                    <th scope="col" role="columnheader">
                      <span className="sr-only">Open chart</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((row, i) => {
                    const newGroup = grouped && (i === 0 || visible[i - 1].date !== row.date);
                    const days = daysBetween(row.date, today);
                    return (
                      <Fragment key={row.id}>
                        {newGroup && (
                          <tr className="group-row" role="row">
                            <th colSpan={tab === "breakout" ? 11 : 8} scope="colgroup" role="rowheader">
                              <span className="group-label">
                                <span className="stamp">{dayLabel(row.date, today)}</span>
                                <span>{groupSizes.get(row.date)}</span>
                                {canShare && (
                                  <button
                                    type="button"
                                    className="group-share"
                                    onClick={() => shareDay(row.date, row.exchange)}
                                    aria-label={`Share ${dayLabel(row.date, today)} as an image`}
                                  >
                                    <Share2 size={13} strokeWidth={2} aria-hidden="true" />
                                    Share
                                  </button>
                                )}
                              </span>
                            </th>
                          </tr>
                        )}
                        <tr className="row" role="row" onClick={() => window.open(tvUrl(row), "_blank", "noopener")}>
                          <td role="cell" className="c-mark">
                            {row.type === "dot" ? (
                              <span className={`mark-dot ${row.shade}`} title={row.shade === "dark" ? "Dark green dot" : "Light green dot"} />
                            ) : (
                              <DiamondMark size={12} />
                            )}
                          </td>
                          <td role="cell" className="c-stock">
                            <a
                              className="symbol"
                              href={tvUrl(row)}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {row.symbol}
                            </a>
                            {row.listedOn && row.listedOn >= ipoSince && (
                              <span className="ipo" title={`Listed ${shortDate(row.listedOn)}`}>
                                IPO
                              </span>
                            )}
                            {row.name !== row.symbol && (
                              <>
                                <span className="company">{row.name}</span>
                                <span className="company-short" title={row.name}>
                                  {shortName(row.name)}
                                </span>
                              </>
                            )}
                          </td>
                          {row.type === "breakout" && (
                            <td role="cell" className="c-date">
                              <span className="stamp">{row.dotDate ? dayLabel(row.dotDate, today) : "—"}</span>
                            </td>
                          )}
                          <td role="cell" className="c-date">
                            {/* A breakout today stands out in purple. */}
                            <span className={row.type === "breakout" && row.date === today ? "stamp today-breakout" : "stamp"}>
                              {dayLabel(row.date, today)}
                            </span>
                          </td>
                          {row.type === "dot" ? (
                            <td role="cell" className="c-days">{days}d</td>
                          ) : (
                            <td role="cell" className="c-close">₹{price.format(row.close)}</td>
                          )}
                          <td role="cell" className="c-ema">
                            <EmaOrder order={row.emaOrder} />
                          </td>
                          {row.type === "dot" && <td role="cell" className="c-close">₹{price.format(row.close)}</td>}
                          <td role="cell" className={row.rvol >= 1.5 ? "c-vol vol-hot" : "c-vol"}>{row.rvol.toFixed(1)}×</td>
                          {row.type === "breakout" && <MetricCells row={row} />}
                          <td role="cell" className="c-open">
                            <ArrowUpRight size={16} strokeWidth={1.75} aria-hidden="true" />
                          </td>
                        </tr>
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {filtered.length > limit && (
          <div className="more">
            <button type="button" className="button" onClick={() => setLimit((l) => l + PAGE)}>
              Show more ({filtered.length - limit} left)
            </button>
          </div>
        )}
      </div>
      {canShare && <ShareDialog request={sharing} onClose={closeShare} />}
    </>
  );
}

/** Δ, ADR % and RSI cells for the Purple Diamond table. ADR above 4% and RSI above 55 are highlighted, as in the indicator. */
function MetricCells({ row }: { row: SignalRow }) {
  const d = delta(row);
  return (
    <>
      <td role="cell" className={d == null ? "c-num" : d > 0 ? "c-num up" : d < 0 ? "c-num down" : "c-num"}>
        {d == null ? "—" : signed(d)}
      </td>
      <td role="cell" className={row.adrPct != null && row.adrPct > 4 ? "c-num vol-hot" : "c-num"}>
        {row.adrPct == null ? "—" : `${row.adrPct.toFixed(2)}%`}
      </td>
      <td role="cell" className={row.rsi != null && row.rsi > 55 ? "c-num vol-hot" : "c-num"}>
        {row.rsi == null ? "—" : row.rsi.toFixed(1)}
      </td>
    </>
  );
}
