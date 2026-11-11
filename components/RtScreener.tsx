"use client";

import { Search, Share2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChipMenu } from "@/components/ChipMenu";
import { EmaOrder } from "@/components/EmaOrder";
import { ShareDialog, type ShareRequest } from "@/components/ShareDialog";
import { SiteFooter } from "@/components/SiteFooter";
import { TableLoader } from "@/components/TableLoader";
import { TimeframeSelect } from "@/components/TimeframeSelect";
import { dayLabel, shortDate } from "@/lib/dates";
import { isStacked } from "@/lib/ema";
import { loadFno } from "@/lib/fno";
import { fetchRetests, RT_WINDOW, TIGHT_MIN, type RtRow } from "@/lib/retest";
import { renderRtImage } from "@/lib/rt-share-image";
import { STATE_HINT, STATE_LABEL, type ThemeState } from "@/lib/themes";
import { fetchThemes } from "@/lib/themes-query";
import type { Exchange, Timeframe } from "@/lib/types";

const PAGE = 150;
const price = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
const signed = (n: number | null, places = 1) => (n == null ? "—" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(places)}%`);
const tvUrl = (exchange: string, s: string) => `https://www.tradingview.com/chart/?symbol=${encodeURIComponent(`${exchange}:${s}`)}`;

// Kept for the life of the browser tab, so switching tabs back is instant.
const memory = new Map<string, RtRow[]>();

type Props = {
  exchange: Exchange;
  today: string;
  demo: boolean;
  showThemes: boolean;
  /** Share images are for the admin, like the other tabs'. */
  canShare?: boolean;
  timeframe?: Timeframe;
  onTimeframe?: (tf: Timeframe) => void;
};

/** RT tab: GD Breakouts whose price came back to the 10 / 20 EMA, and inside candles after the breakout. */
export function RtScreener({ exchange, today, demo, showThemes, canShare = false, timeframe = "D", onTimeframe }: Props) {
  const [sharing, setSharing] = useState<ShareRequest | null>(null);
  const closeShare = useCallback(() => setSharing(null), []);
  const key = `${exchange}|${timeframe}`;
  const [rows, setRows] = useState<RtRow[] | undefined>(() => memory.get(key));
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"all" | "retesting" | "bounced">("all");
  const [ema, setEma] = useState<0 | 10 | 20>(0);
  const [insideOnly, setInsideOnly] = useState(false);
  const [tightOnly, setTightOnly] = useState(false);
  const [dryOnly, setDryOnly] = useState(false);
  const [squeezeOnly, setSqueezeOnly] = useState(false);
  const [stackedOnly, setStackedOnly] = useState(false);
  const [fnoOnly, setFnoOnly] = useState(false);
  const [fnoSet, setFnoSet] = useState<Set<string> | null>(null);
  const [strongOnly, setStrongOnly] = useState(false);
  const [themeOf, setThemeOf] = useState<Map<string, { name: string; state: ThemeState }> | null>(null);
  const [limit, setLimit] = useState(PAGE);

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
        if (fnoOnly && exchange === "NSE" && !fnoSet?.has(r.symbol)) return false;
        if (strongOnly && tagsOn) {
          const th = themeOf!.get(r.symbol);
          if (!th || (th.state !== "leading" && th.state !== "emerging")) return false;
        }
        return true;
      })
        // Tightest first, then the newest retest.
        .sort((a, b) => (b.tight ?? -1) - (a.tight ?? -1) || (b.touchDate ?? "").localeCompare(a.touchDate ?? "")),
    [rows, q, status, ema, insideOnly, tightOnly, dryOnly, squeezeOnly, stackedOnly, fnoOnly, fnoSet, strongOnly, tagsOn, themeOf, exchange],
  );
  const visible = filtered.slice(0, limit);
  const filtersActive = q || status !== "all" || ema || insideOnly || tightOnly || dryOnly || squeezeOnly || stackedOnly || fnoOnly || strongOnly;
  const clear = () => {
    setQuery("");
    setStatus("all");
    setEma(0);
    setInsideOnly(false);
    setTightOnly(false);
    setDryOnly(false);
    setSqueezeOnly(false);
    setStackedOnly(false);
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

  const chip = (on: boolean, label: string, onClick: () => void, title?: string) => (
    <button
      type="button"
      className="chip"
      aria-pressed={on}
      title={title}
      onClick={() => {
        onClick();
        setLimit(PAGE);
      }}
    >
      {label}
    </button>
  );
  const unit = timeframe === "W" ? "weeks" : "sessions";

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
            placeholder="Search symbol or company"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(PAGE);
            }}
          />
        </label>
        <div className="chips" role="group" aria-label="RT filters" ref={chipsRef}>
          {onTimeframe && <TimeframeSelect value={timeframe} onChange={onTimeframe} />}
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
            title="Retesting: at the 10 / 20 EMA, no close above the retest candle's high yet. Bounced: it has closed above it."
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
            title="The EMA the retest reached"
          />
          {chip(tightOnly, "Tight", () => setTightOnly((v) => !v), `Tightness ${TIGHT_MIN}+ of 100: shrinking ranges, tight closes, squeeze, quiet volume`)}
          {chip(dryOnly, "Dry-up", () => setDryOnly((v) => !v), "Volume under 70% of its 20-day average, or the lowest in 10 sessions")}
          {chip(squeezeOnly, "Squeeze", () => setSqueezeOnly((v) => !v), "Bollinger Bands inside the Keltner Channel: volatility at a low")}
          {chip(insideOnly, "Inside", () => setInsideOnly((v) => !v), "Candles inside the breakout candle, or the latest candle inside the one before")}
          {chip(stackedOnly, "Stacked EMAs", () => setStackedOnly((v) => !v))}
          {exchange === "NSE" && chip(fnoOnly, "FnO", () => setFnoOnly((v) => !v), "Only stocks with futures & options on NSE")}
          {tagsOn && chip(strongOnly, "Strong themes", () => setStrongOnly((v) => !v), "Only stocks whose strongest theme is Emerging or Leading")}
        </div>
      </div>

      <p className="rs-context">
        <span>
          GD Breakouts in the last {RT_WINDOW} {unit} that came back to the 10 / 20 EMA, still above the 50 EMA and the GD low.
        </span>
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
                    <th scope="col" role="columnheader">
                      Breakout
                    </th>
                    <th scope="col" role="columnheader" className="right">
                      LTP
                    </th>
                    <th scope="col" role="columnheader" className="right" title="Close above this for the bounce (the breakout candle's high while inside it)">
                      Trigger
                    </th>
                    <th scope="col" role="columnheader" className="right" title="The GD candle's low, and how far below the latest close">
                      Stop
                    </th>
                    <th scope="col" role="columnheader" className="right" title="Latest close vs the EMA it retested (10 or 20)">
                      From EMA
                    </th>
                    <th scope="col" role="columnheader" title="Tightness 0–100: shrinking ranges, tight closes, squeeze, inside candles and quiet volume">
                      Tight
                    </th>
                    <th
                      scope="col"
                      role="columnheader"
                      title="×N inside the breakout candle · IB inside bar · NR7 narrowest range of 7 · SQZ squeeze · DRY volume dry-up · PP pocket pivot"
                    >
                      Setup
                    </th>
                    <th scope="col" role="columnheader">
                      EMA order
                    </th>
                    <th scope="col" role="columnheader" className="right">
                      RSI
                    </th>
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
                          <a className="symbol" href={tvUrl(exchange, r.symbol)} target="_blank" rel="noopener noreferrer">
                            {r.symbol}
                          </a>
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
                          {r.close == null ? "—" : `₹${price.format(r.close)}`}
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
                              title={[
                                r.spread3 != null ? `last 3 closes within ${r.spread3.toFixed(1)}%` : "",
                                r.rangeRatio != null ? `range ${Math.round(r.rangeRatio * 100)}% of its 20-day average` : "",
                                r.volRatio != null ? `volume ${r.volRatio.toFixed(1)}× its average` : "",
                              ]
                                .filter(Boolean)
                                .join(" · ")}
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
                            {r.insideCount > 0 && <span className="rt-inside" title="Candles since the breakout, all inside the breakout candle">×{r.insideCount}</span>}
                            {r.insideBar && <span className="rt-inside ib" title="Inside bar: the latest candle inside the one before">IB</span>}
                            {r.nr7 && <span className="rt-tag" title="Narrowest range of the last 7 candles">NR7</span>}
                            {r.squeeze && <span className="rt-tag" title="Squeeze: Bollinger Bands inside the Keltner Channel">SQZ</span>}
                            {r.dryUp && <span className="rt-tag dry" title="Volume dry-up: under 70% of its 20-day average, or the lowest in 10 sessions">DRY</span>}
                            {r.pocketPivot && <span className="rt-tag pp" title="Pocket pivot: an up day on more volume than any down day in the 10 before">PP</span>}
                            {!r.insideCount && !r.insideBar && !r.nr7 && !r.squeeze && !r.dryUp && !r.pocketPivot && <span className="quiet">—</span>}
                          </span>
                        </td>
                        <td role="cell" className="c-ema">
                          <EmaOrder order={r.emaOrder} />
                        </td>
                        <td role="cell" className={r.rsi != null && r.rsi >= 55 ? "c-num metric-hot" : "c-num"}>
                          {r.rsi == null ? "—" : r.rsi.toFixed(1)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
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
