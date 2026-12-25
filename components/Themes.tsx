"use client";

import Link from "next/link";
import { readKept, useKept, writeKept } from "@/lib/kept";
import { chartUrl } from "@/lib/chart/url";
import { pickChart } from "@/components/ChartPicker";
import { WatchStar } from "@/components/WatchStar";
import { isDemo } from "@/lib/config";
import { ChartGantt, ChevronDown, Flame, Info, Orbit, Share2, Rocket, Sprout, X, Zap } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { EmaOrder } from "@/components/EmaOrder";
import { MarketHealth } from "@/components/MarketHealth";
import { MarketSide } from "@/components/MarketSide";
import { ThemeSearch } from "@/components/ThemeSearch";
import { DiamondMark } from "@/components/Marks";
import { TableLoader } from "@/components/TableLoader";
import { ShareDialog, type ShareRequest } from "@/components/ShareDialog";
import { MapDrawer } from "@/components/ThemeMap";
import { TimelineDrawer } from "@/components/ThemeTimeline";
import { SortToggle } from "@/components/SortToggle";
import { renderThemesImage } from "@/lib/theme-share-image";
import { useModalFocus } from "@/lib/use-modal-focus";
import { shortDate } from "@/lib/dates";
import { parseOrder } from "@/lib/ema";
import { fetchThemes } from "@/lib/themes-query";
import {
  FIT_CHECKS,
  FIT_MIN,
  MOOD_FACTORS,
  STATE_HINT,
  STATE_LABEL,
  THEME_PERIODS,
  type Theme,
  type ThemeFeed,
  type ThemePeriod,
  type ThemeState,
  type ThemeStock,
} from "@/lib/themes";
import "./themes.css";

type Sort = "score" | "rising" | "fit" | "move";

const SORTS: [Sort, string, string][] = [
  ["score", "Strongest", "Highest theme strength first"],
  ["rising", "Rising", "Biggest gain in strength over the last week first"],
  ["fit", "Fit", "Most stocks passing the LuxBoom checklist first"],
  ["move", "Move", "Biggest move over the chosen period first"],
];

const STATES: ThemeState[] = ["emerging", "leading", "fading", "lagging"];

const PERIOD_WORDS: Record<ThemePeriod, string> = { d: "today", t: "over 3 days", w: "over 1 week", m: "over 1 month", q: "over 3 months" };

// Kept for the life of the browser tab, like the screener's feeds.
const memory: { feed?: ThemeFeed | null; at?: number } = {};
const FRESH_MS = 2 * 60 * 1000;

/** "+2.76%" / "−0.40%" with a true minus sign. */
function pct(n: number | null | undefined, places = 2) {
  if (n == null || !Number.isFinite(n)) return "—";
  return `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(places)}%`;
}

function signedNum(n: number, places = 1) {
  return `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(places)}`;
}

const tone = (n: number | null | undefined) => (n == null || n === 0 ? "flat" : n > 0 ? "up" : "down");



type Props = {
  demo: boolean;
  isAdmin: boolean;
  /** The exchange picked in the top bar; themes always use NSE stocks. */
  exchange: string;
};

export function Themes({ demo, isAdmin, exchange }: Props) {
  const [feed, setFeed] = useState<ThemeFeed | null | undefined>(memory.feed);
  const [error, setError] = useState<string | null>(null);
  const [period, setPeriod] = useKept<ThemePeriod>("themes.period", "d");
  const [sort, setSort] = useKept<Sort>("themes.sort", "score");
  // Flips any sort: best first (default) or weakest first.
  const [reversed, setReversed] = useKept("themes.reversed", false);
  const [open, setOpen] = useState<Set<number>>(() => new Set(readKept<number[]>("themes.open", { share: false }) ?? []));
  useEffect(() => writeKept("themes.open", [...open], { share: false }), [open]);
  const [ignitionOnly, setIgnitionOnly] = useKept("themes.ignition", false);
  const [guideSlot, setGuideSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const phone = window.matchMedia("(max-width: 759px)");
    const pick = () => setGuideSlot(phone.matches ? document.querySelector<HTMLElement>(".topbar-slot") : null);
    pick();
    phone.addEventListener("change", pick);
    return () => phone.removeEventListener("change", pick);
  }, []);
  const [rotationOpen, setRotationOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const closeMap = useCallback(() => setMapOpen(false), []);
  const [sharing, setSharing] = useState<ShareRequest | null>(null);
  const closeShare = useCallback(() => setSharing(null), []);
  const closeRotation = useCallback(() => setRotationOpen(false), []);
  // From the timeline or the map: open that theme in the list and bring it into view.
  const pickTheme = useCallback((id: number) => {
    setRotationOpen(false);
    setMapOpen(false);
    setIgnitionOnly(false);
    setOpen((s) => new Set(s).add(id));
    window.setTimeout(() => {
      const el = document.getElementById(`theme-${id}`);
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
      el?.querySelector<HTMLButtonElement>(".theme-row")?.focus({ preventScroll: true });
    }, 300);
  }, []);
  const states = useRef<HTMLDetailsElement>(null);

  // The States panel closes when you tap anywhere else.
  useEffect(() => {
    const close = (e: PointerEvent) => {
      const el = states.current;
      if (el?.open && !el.contains(e.target as Node)) el.open = false;
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  useEffect(() => {
    if (memory.feed !== undefined && memory.at && Date.now() - memory.at < FRESH_MS) return;
    let live = true;
    fetchThemes(demo).then(
      (f) => {
        memory.feed = f;
        memory.at = Date.now();
        if (live) {
          setFeed(f);
          setError(null);
        }
      },
      () => live && setError("Couldn't load the themes. Check your connection and try again."),
    );
    return () => {
      live = false;
    };
  }, [demo]);

  const [setupsOpen, setSetupsOpen] = useState(false);
  const closeSetups = useCallback(() => setSetupsOpen(false), []);
  const setups = useMemo(() => setupsOf(feed?.themes ?? []), [feed]);
  const [earlyOpen, setEarlyOpen] = useState(false);
  const closeEarly = useCallback(() => setEarlyOpen(false), []);
  const early = useMemo(() => earlyOf(feed?.themes ?? []), [feed]);
  const lit = useMemo(() => (feed?.themes ?? []).filter((t) => t.ignition?.on).length, [feed]);

  const themes = useMemo(() => {
    const list = (feed?.themes ?? []).filter((t) => !ignitionOnly || t.ignition?.on);
    const rising = (t: Theme) => t.score - (t.scoreW ?? t.score);
    const fitShare = (t: Theme) => (t.count ? (t.fit ?? 0) / t.count : 0);
    if (sort === "score") list.sort((a, b) => a.rank - b.rank);
    else if (sort === "rising") list.sort((a, b) => rising(b) - rising(a) || a.rank - b.rank);
    else if (sort === "fit") list.sort((a, b) => fitShare(b) - fitShare(a) || (b.fit ?? 0) - (a.fit ?? 0) || a.rank - b.rank);
    else list.sort((a, b) => (b.ret[period] ?? -Infinity) - (a.ret[period] ?? -Infinity));
    return reversed ? list.reverse() : list;
  }, [feed, sort, period, ignitionOnly, reversed]);

  // Bars are scaled to the biggest move in view, so the strongest theme fills its half.
  const scale = useMemo(() => Math.max(0.01, ...themes.map((t) => Math.abs(t.ret[period] ?? 0))), [themes, period]);

  const toggle = (id: number) =>
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  if (error && !feed) {
    return (
      <p className="notice" role="alert">
        <Info size={15} strokeWidth={1.75} aria-hidden="true" />
        {error}
      </p>
    );
  }

  if (feed === undefined) {
    return (
      <TableLoader label="Loading themes" />
    );
  }

  if (!feed || feed.themes.length === 0) {
    return (
      <div className="empty">
        <p>Theme readings appear after the next scan.</p>
        {isAdmin && <p className="themes-empty-admin">Set up themes in Admin → Themes.</p>}
      </div>
    );
  }

  const periodLabel = THEME_PERIODS.find(([p]) => p === period)?.[1] ?? "";
  const nifty = feed.nifty?.ret?.[period];

  // The four states, Fit and Ignition, tucked behind a small button. On phones it sits beside the
  // tab's title in the top bar, so the buttons below fit on one line.
  const guide = (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- only stops clicks reaching the backdrop, or a mouse shortcut with a keyboard control inside
    <details
      ref={states}
      className="theme-states"
      onKeyDown={(e) => {
        if (e.key === "Escape" && e.currentTarget.open) {
          e.currentTarget.open = false;
          e.currentTarget.querySelector("summary")?.focus();
        }
      }}
    >
      <summary title="What states, Fit and Ignition mean">
        <Info size={14} strokeWidth={1.75} aria-hidden="true" />
        <span>Guide</span>
      </summary>
      <div className="theme-guide">
        <ul className="theme-legend" aria-label="Theme states">
          {STATES.map((s) => (
            <li key={s}>
              <span className={`state-pill state-${s}`}>{STATE_LABEL[s]}</span>
              <span className="theme-legend-hint">{STATE_HINT[s]}</span>
            </li>
          ))}
        </ul>
        <div className="theme-guide-item">
          <span className="fit-pill">Fit</span>
          <span>
            Stocks passing at least {FIT_MIN} of the LuxBoom checks: EMAs stacked, RSI 55+, ADR above 4%, volume 2× average.
          </span>
        </div>
        <div className="theme-guide-item">
          <span className="ignition-badge">
            <Flame size={12} strokeWidth={2.25} aria-hidden="true" />
            Ignition
          </span>
          <span>3 or more GDs, or 2 or more GD Breakouts, across the theme in the last 5 sessions.</span>
        </div>
      </div>
    </details>
  );

  return (
    <div className="themes">
      <div className="filters theme-filters">
        <ThemeSearch themes={feed.themes} setups={setups} early={early} isAdmin={isAdmin} demo={demo} onTheme={pickTheme} />
        <div className="chips" role="group" aria-label="Period">
          {THEME_PERIODS.map(([value, label]) => (
            <button
              key={value}
              type="button"
              className="chip"
              aria-pressed={period === value}
              aria-label={value === "d" ? "Today" : undefined}
              onClick={() => setPeriod(value)}
            >
              {value === "d" ? (
                <>
                  <span className="period-long">{label}</span>
                  <span className="period-short" aria-hidden="true">
                    T
                  </span>
                </>
              ) : (
                label
              )}
            </button>
          ))}
        </div>
        <div className="chips theme-sorts" role="group" aria-label="Sort by">
          <SortToggle reversed={reversed} onToggle={() => setReversed((r) => !r)} />
          {SORTS.map(([value, label, hint]) => (
            <button key={value} type="button" className="chip" aria-pressed={sort === value} title={hint} onClick={() => setSort(value)}>
              {label}
            </button>
          ))}
        </div>
        <div className="chips theme-sorts" role="group" aria-label="Filter">
          <button
            type="button"
            className="chip ignition-chip"
            aria-pressed={ignitionOnly}
            title="Only themes with a cluster of LuxBoom signals: 3+ GDs or 2+ GD Breakouts in 5 sessions"
            onClick={() => setIgnitionOnly((v) => !v)}
          >
            <Flame size={14} strokeWidth={2} aria-hidden="true" />
            Ignition
            <span className="ignition-chip-count">{lit}</span>
          </button>
        </div>
      </div>

      <div className="mood-row">
        <MarketMood feed={feed} nifty={nifty ?? null} periodLabel={periodLabel} />
        <MarketSide feed={feed} setups={setups} demo={demo} />
      </div>
      {feed.market?.health && <MarketHealth health={feed.market.health} asOf={feed.asOf} />}

      <div className="theme-context">
        {guideSlot ? createPortal(guide, guideSlot) : guide}
        <button type="button" className="theme-map-button" onClick={() => setMapOpen(true)} aria-haspopup="dialog">
          <Orbit size={14} strokeWidth={1.75} aria-hidden="true" />
          Map
        </button>
        <button type="button" className="theme-map-button" onClick={() => setRotationOpen(true)} aria-haspopup="dialog">
          <ChartGantt size={14} strokeWidth={1.75} aria-hidden="true" />
          Timeline
        </button>
        <button type="button" className="theme-map-button" onClick={() => setSetupsOpen(true)} aria-haspopup="dialog">
          <Sprout size={14} strokeWidth={1.75} aria-hidden="true" />
          Setups <span className="ignition-chip-count">{setups.length}</span>
        </button>
        <button type="button" className="theme-map-button" onClick={() => setEarlyOpen(true)} aria-haspopup="dialog">
          <Rocket size={14} strokeWidth={1.75} aria-hidden="true" />
          Early <span className="ignition-chip-count">{early.length}</span>
        </button>
        {isAdmin && themes.length > 0 && (
          <button
            type="button"
            className="theme-map-button"
            onClick={() => {
              const sortLabel = SORTS.find(([s]) => s === sort)?.[1] ?? "";
              const shown = themes;
              setSharing({
                type: "themes",
                date: feed.asOf,
                exchange: "NSE",
                stocks: [],
                fileName: `luxboom-themes-${periodLabel.toLowerCase()}-${feed.asOf}.png`,
                alt: `Themes, ${periodLabel}, ${sortLabel}, as of ${shortDate(feed.asOf)}`,
                render: () =>
                  renderThemesImage({ themes: shown, period, periodLabel, sortLabel: `${sortLabel}${reversed ? " · lowest first" : ""}${ignitionOnly ? " · Ignition" : ""}`, asOf: feed.asOf, nifty }),
              });
            }}
            aria-label="Share the themes as an image"
          >
            <Share2 size={14} strokeWidth={1.75} aria-hidden="true" />
            Share
          </button>
        )}
        {exchange !== "NSE" && <p className="theme-note">Themes use NSE stocks.</p>}
      </div>

      <div className="theme-head" aria-hidden="true">
        <span>Theme</span>
        <span>State</span>
        <span className="right">Rank</span>
        <span className="center">Move {periodLabel}</span>
        <span className="right">Return</span>
        <span className="right">Breadth</span>
        <span className="center">Signals</span>
        <span className="center">Fit</span>
        <span className="right">Score</span>
        <span />
      </div>

      {themes.length === 0 && <p className="theme-none">No theme has an Ignition right now.</p>}
      <ul className="theme-list" aria-label={`Themes by ${SORTS.find(([s]) => s === sort)?.[1].toLowerCase()}, ${reversed ? "lowest" : "highest"} first`}>
        {themes.map((t) => (
          <ThemeRow
            key={t.id}
            theme={t}
            period={period}
            periodLabel={periodLabel}
            scale={scale}
            open={open.has(t.id)}
            onToggle={() => toggle(t.id)}
            isAdmin={isAdmin}
            totalThemes={feed.themes.length}
          />
        ))}
      </ul>
      {isAdmin && <ShareDialog request={sharing} onClose={closeShare} />}
      <SetupsDrawer open={setupsOpen} onClose={closeSetups} setups={setups} />
      <EarlyDrawer open={earlyOpen} onClose={closeEarly} early={early} />
      <MapDrawer open={mapOpen} onClose={closeMap} feed={feed} onPick={pickTheme} />
      <TimelineDrawer open={rotationOpen} onClose={closeRotation} feed={feed} canShare={isAdmin} onPick={pickTheme} />
      <p className="theme-foot">
        Theme strength compares each theme with the others (0–100), from 1-month and 1-week strength against Nifty 50, how many
        stocks are above their 50-day EMA, stacked EMAs, recent LuxBoom signals and new 52-week highs. For study, not a
        recommendation. Fit and Ignition use the LuxBoom checklist and signals; they don&apos;t change the strength score.
      </p>
    </div>
  );
}

function RankChange({ theme }: { theme: Theme }) {
  if (theme.rankW == null) return <span className="rank-change flat">–</span>;
  const diff = theme.rankW - theme.rank; // positive: moved up the table
  const title = `Rank ${theme.rank}, was ${theme.rankW} a week ago`;
  if (diff === 0)
    return (
      <span className="rank-change flat" title={title}>
        <span aria-hidden="true">–</span>
        <span className="sr-only">{title}, no change</span>
      </span>
    );
  return (
    <span className={diff > 0 ? "rank-change up" : "rank-change down"} title={title}>
      <span aria-hidden="true">
        {diff > 0 ? "▲" : "▼"}
        {Math.abs(diff)}
      </span>
      <span className="sr-only">
        {title}, {diff > 0 ? "up" : "down"} {Math.abs(diff)}
      </span>
    </span>
  );
}

function Bar({ value, scale }: { value: number | null | undefined; scale: number }) {
  const v = value ?? 0;
  const width = `${Math.min(50, (Math.abs(v) / scale) * 50)}%`;
  return (
    <span className="theme-bar" aria-hidden="true">
      <span className={v >= 0 ? "theme-bar-fill up" : "theme-bar-fill down"} style={v >= 0 ? { left: "50%", width } : { right: "50%", width }} />
    </span>
  );
}

function ThemeRow({
  theme: t,
  period,
  periodLabel,
  scale,
  open,
  onToggle,
  isAdmin,
  totalThemes,
}: {
  theme: Theme;
  period: ThemePeriod;
  periodLabel: string;
  scale: number;
  open: boolean;
  onToggle: () => void;
  isAdmin: boolean;
  totalThemes: number;
}) {
  const ret = t.ret[period];
  const rs = t.rs[period];
  const panelId = `theme-panel-${t.id}`;
  const change = t.scoreW == null ? null : t.score - t.scoreW;

  return (
    <li className="theme-item" data-open={open} id={`theme-${t.id}`}>
      <button type="button" className="theme-row" aria-expanded={open} aria-controls={panelId} onClick={onToggle}>
        <span className="theme-name">
          <span className="theme-name-line">
            {t.name}
            {t.ignition?.on && <IgnitionBadge ignition={t.ignition} compact />}
          </span>
          <span className="theme-count">{t.count} stocks</span>
          {(t.ignition?.on || t.badges) && (
            <span className="theme-tags">
              {t.ignition?.on && <IgnitionBadge ignition={t.ignition} />}
              <ThemeBadges theme={t} />
            </span>
          )}
        </span>
        <span className="theme-state">
          <span
            className={`state-pill state-${t.state}`}
            title={`${STATE_HINT[t.state]}${t.stateDays ? ` (for ${t.stateDays} session${t.stateDays === 1 ? "" : "s"})` : ""}`}
          >
            {STATE_LABEL[t.state]}
            {t.stateDays ? <span className="state-days">· {t.stateDays}d</span> : null}
          </span>
        </span>
        <span className="theme-rank">
          <span className="theme-rank-no" aria-hidden="true">
            #{t.rank}
          </span>
          <RankChange theme={t} />
          {t.rankHistory && <RankSpark ranks={t.rankHistory} total={totalThemes} />}
        </span>
        <span className="theme-move">
          <Bar value={ret} scale={scale} />
        </span>
        <span className="theme-return">
          <span className={`theme-ret tone-${tone(ret)}`}>
            <span className="sr-only">Return {PERIOD_WORDS[period]} </span>
            {pct(ret)}
          </span>
          {rs != null && (
            <span className="theme-rs">
              vs Nifty <span className={`tone-${tone(rs)}`}>{signedNum(rs)}</span>
            </span>
          )}
        </span>
        <span className="theme-breadth" title="Stocks above their 50-day EMA">
          <span className="theme-chip">
            {t.breadth50}% <span className="theme-chip-unit">&gt; 50 EMA</span>
          </span>
        </span>
        <span className="theme-signals" title="Stocks with a GD or GD Breakout in the last 10 sessions">
          <span className="theme-signal">
            <span className="mark-dot dark" aria-hidden="true" />
            {t.dots}
            <span className="sr-only"> GDs</span>
          </span>
          <span className="theme-signal">
            <DiamondMark size={10} />
            {t.breakouts}
            <span className="sr-only"> GD breakouts</span>
          </span>
        </span>
        <FitMeter theme={t} />
        <span
          className="theme-score"
          title={change == null ? `Strength ${t.score} of 100` : `Strength ${t.score} of 100, ${signedNum(change, 0)} over the last week`}
        >
          <span className="sr-only">Strength </span>
          {t.score}
          {change != null && change !== 0 && (
            <span className={change > 0 ? "theme-score-change up" : "theme-score-change down"}>
              {signedNum(change, 0)}
            </span>
          )}
        </span>
        <span className="theme-chevron" aria-hidden="true">
          <ChevronDown size={16} strokeWidth={1.75} />
        </span>
      </button>

      {open && (
        <div className="theme-panel" id={panelId} role="region" aria-label={`${t.name} stocks`}>
          {/* Phones: the figures that don't fit in the row. */}
          <dl className="theme-panel-stats">
            <div>
              <dt>Score</dt>
              <dd>
                {t.score}
                {change != null && change !== 0 && (
                  <span className={change > 0 ? "theme-score-change up" : "theme-score-change down"}> {signedNum(change, 0)}</span>
                )}
              </dd>
            </div>
            {rs != null && (
              <div>
                <dt>vs Nifty</dt>
                <dd className={`tone-${tone(rs)}`}>{signedNum(rs)}</dd>
              </div>
            )}
            <div>
              <dt>&gt; 50 EMA</dt>
              <dd>{t.breadth50}%</dd>
            </div>
            <div>
              <dt>Signals</dt>
              <dd className="theme-panel-signals">
                <span className="mark-dot dark" aria-hidden="true" />
                {t.dots}
                <span className="sr-only"> GDs, </span>
                <DiamondMark size={10} />
                {t.breakouts}
                <span className="sr-only"> GD breakouts</span>
              </dd>
            </div>
            {t.fit != null && (
              <div>
                <dt>Fit</dt>
                <dd>
                  {t.fit}/{t.count}
                </dd>
              </div>
            )}
          </dl>
          {t.timeline && t.timeline.length > 0 && <SignalTimeline timeline={t.timeline} ignition={t.ignition} />}
          <ThemeStocks theme={t} period={period} periodLabel={periodLabel} />
          {isAdmin && t.missing.length > 0 && (
            <p className="theme-missing">
              Not found on NSE or no data: {t.missing.join(", ")}. Fix the basket in Admin → Themes.
            </p>
          )}
        </div>
      )}
    </li>
  );
}

function ThemeStocks({ theme, period, periodLabel }: { theme: Theme; period: ThemePeriod; periodLabel: string }) {
  const stocks = useMemo(
    () => [...theme.stocks].sort((a, b) => (b.ret[period] ?? -Infinity) - (a.ret[period] ?? -Infinity)),
    [theme.stocks, period],
  );
  if (stocks.length === 0) return <p className="theme-missing">No stock data for this theme yet.</p>;
  return (
    <div className="theme-stocks-scroll">
      <table className="theme-stocks">
        <caption className="sr-only">
          {theme.name}: {stocks.length} stocks, by return {PERIOD_WORDS[period]}
        </caption>
        <thead>
          <tr>
            <th scope="col">Stock</th>
            <th scope="col" className="right">
              {periodLabel}
            </th>
            <th scope="col">Fit</th>
            <th scope="col">EMA order</th>
            <th scope="col" className="right">
              RSI
            </th>
            <th scope="col" className="center">
              &gt; 50 EMA
            </th>
            <th scope="col">Signals</th>
          </tr>
        </thead>
        <tbody>
          {stocks.map((s) => (
            <StockRow key={s.symbol} stock={s} period={period} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StockRow({ stock: s, period }: { stock: ThemeStock; period: ThemePeriod }) {
  const ret = s.ret[period];
  return (
    <tr>
      <td>
        <Link className="theme-symbol" href={chartUrl("NSE", s.symbol)} prefetch={false} onClick={(e) => pickChart(e, "NSE", s.symbol)} title={`Open the ${s.symbol} chart`}>
          {s.symbol}
        </Link>
        <WatchStar demo={isDemo} exchange="NSE" symbol={s.symbol} />
        <span className="theme-company">{s.name}</span>
      </td>
      <td className={`right num tone-${tone(ret)}`}>{pct(ret)}</td>
      <td>
        <StockFit stock={s} />
      </td>
      <td>
        <EmaOrder order={parseOrder(s.emaOrder)} />
      </td>
      <td className={s.rsi != null && s.rsi >= 55 ? "right num metric-hot" : "right num"}>{s.rsi == null ? "—" : s.rsi.toFixed(1)}</td>
      <td className="center">
        {s.above50 ? (
          <span className="theme-tick" title="Above its 50-day EMA">
            ✓<span className="sr-only">Above</span>
          </span>
        ) : (
          <span className="theme-dash" title="Below its 50-day EMA">
            –<span className="sr-only">Below</span>
          </span>
        )}
      </td>
      <td>
        <span className="theme-marks">
          {s.dot && (
            <span className="theme-mark" title={`GD on ${shortDate(s.dot)}`}>
              <span className="mark-dot dark" aria-hidden="true" />
              <span className="sr-only">GD on {shortDate(s.dot)}</span>
            </span>
          )}
          {s.breakout && (
            <span className="theme-mark" title={`GD Breakout on ${shortDate(s.breakout)}`}>
              <DiamondMark size={10} />
              <span className="sr-only">GD Breakout on {shortDate(s.breakout)}</span>
            </span>
          )}
          {s.newHigh && <span className="theme-tag">52W high</span>}
          {!s.dot && !s.breakout && !s.newHigh && <span className="theme-dash">–</span>}
        </span>
      </td>
    </tr>
  );
}

/** `compact`: the flame alone, beside the name on phones (the full badge sits on the stock-count line). */
function IgnitionBadge({ ignition, compact = false }: { ignition: NonNullable<Theme["ignition"]>; compact?: boolean }) {
  const parts = [ignition.dots && `${ignition.dots} GD${ignition.dots === 1 ? "" : "s"}`, ignition.breakouts && `${ignition.breakouts} GD Breakout${ignition.breakouts === 1 ? "" : "s"}`]
    .filter(Boolean)
    .join(" and ");
  const title = `Ignition: ${parts} in the last 5 sessions${ignition.since ? `, since ${shortDate(ignition.since)}` : ""}`;
  return (
    <span className={compact ? "ignition-badge compact" : "ignition-badge"} title={title}>
      <Flame size={12} strokeWidth={2.25} aria-hidden="true" />
      {!compact && <span className="ignition-word">Ignition</span>}
      <span className="sr-only">. {title}</span>
    </span>
  );
}

/** How many of the theme's stocks pass the checklist, as "4/12" over a small meter. */
function FitMeter({ theme: t }: { theme: Theme }) {
  if (t.fit == null) return <span className="theme-fit theme-dash">–</span>;
  const share = t.count ? t.fit / t.count : 0;
  const title = `${t.fit} of ${t.count} stocks pass at least ${FIT_MIN} of the 4 LuxBoom checks`;
  return (
    <span className={share >= 0.5 ? "theme-fit strong" : t.fit > 0 ? "theme-fit some" : "theme-fit none"} title={title}>
      <span className="theme-fit-num" aria-hidden="true">
        {t.fit}
        <span className="theme-fit-of">/{t.count}</span>
      </span>
      <span className="theme-fit-meter" aria-hidden="true">
        <span style={{ width: `${Math.round(share * 100)}%` }} />
      </span>
      <span className="sr-only">Fit: {title}</span>
    </span>
  );
}

/** The four checks for one stock, as small squares that fill when passed. */
function StockFit({ stock: s }: { stock: ThemeStock }) {
  if (!s.checks) return <span className="theme-dash">–</span>;
  const checks = s.checks;
  const passed = FIT_CHECKS.filter(([k]) => checks[k]).map(([, , hint]) => hint);
  const failed = FIT_CHECKS.filter(([k]) => !checks[k]).map(([, , hint]) => hint);
  const title = [passed.length ? `Passes: ${passed.join("; ")}` : "", failed.length ? `Misses: ${failed.join("; ")}` : ""].filter(Boolean).join(". ");
  return (
    <span className={(s.fit ?? 0) >= FIT_MIN ? "stock-fit is-fit" : "stock-fit"} title={title}>
      {FIT_CHECKS.map(([k, label]) => (
        <span key={k} className={checks[k] ? "stock-fit-box on" : "stock-fit-box"} aria-hidden="true">
          {label}
        </span>
      ))}
      <span className="sr-only">
        {s.fit ?? 0} of 4 checks. {title}
      </span>
    </span>
  );
}

/** GDs and GD Breakouts per session over the last 20 sessions, with the Ignition window marked. */
function SignalTimeline({ timeline, ignition }: { timeline: NonNullable<Theme["timeline"]>; ignition: Theme["ignition"] }) {
  const max = Math.max(1, ...timeline.map((t) => t.dots + t.breakouts));
  const total = timeline.reduce((n, t) => n + t.dots + t.breakouts, 0);
  const windowStart = timeline.length - 5;
  return (
    <figure className="signal-timeline">
      <figcaption>
        <span>Signals, last {timeline.length} sessions</span>
        {ignition?.on ? (
          <span className="signal-timeline-note">
            <Flame size={12} strokeWidth={2.25} aria-hidden="true" />
            Ignition{ignition.since ? ` since ${shortDate(ignition.since)}` : ""}
          </span>
        ) : (
          <span className="signal-timeline-quiet">{total ? `${total} in all` : "None yet"}</span>
        )}
      </figcaption>
      <ol className="signal-bars">
        {timeline.map((t, i) => {
          const label = `${shortDate(t.d)}: ${t.dots} GD${t.dots === 1 ? "" : "s"}, ${t.breakouts} GD Breakout${t.breakouts === 1 ? "" : "s"}`;
          return (
            <li key={t.d} className={i >= windowStart ? "in-window" : undefined} title={label}>
              <span className="signal-bar">
                {t.breakouts > 0 && <span className="seg breakout" style={{ height: `${(t.breakouts / max) * 100}%` }} />}
                {t.dots > 0 && <span className="seg dot" style={{ height: `${(t.dots / max) * 100}%` }} />}
              </span>
              <span className="sr-only">{label}</span>
            </li>
          );
        })}
      </ol>
      <div className="signal-axis" aria-hidden="true">
        <span>{shortDate(timeline[0].d)}</span>
        <span className="signal-legend">
          <span className="mark-dot dark" /> GD <DiamondMark size={9} /> GD Breakout
        </span>
        <span>{shortDate(timeline[timeline.length - 1].d)}</span>
      </div>
    </figure>
  );
}

type Setup = { stock: ThemeStock; theme: Theme };

/**
 * Setups in strong themes: stocks with a fresh GD and no GD Breakout yet, inside Emerging or
 * Leading themes; strongest theme first, then the stocks that pass most LuxBoom checks.
 */
function setupsOf(themes: Theme[]): Setup[] {
  const seen = new Set<string>();
  const out: Setup[] = [];
  for (const theme of [...themes].sort((a, b) => b.score - a.score)) {
    if (theme.state !== "leading" && theme.state !== "emerging") continue;
    for (const stock of [...theme.stocks].sort((a, b) => (b.fit ?? 0) - (a.fit ?? 0))) {
      if (!stock.dot || stock.breakout || seen.has(stock.symbol)) continue;
      seen.add(stock.symbol);
      out.push({ stock, theme });
    }
  }
  return out;
}

/** LuxBoom's market mood, 0–100: NSE breadth (above 50 / 200 EMA), Nifty's trend, and how many themes lead. */
function moodScore(feed: ThemeFeed): number | null {
  const m = feed.market;
  if (!m || m.above50 == null) return null;
  const above200 = m.above200 ?? m.above50;
  const trend = (Number(m.niftyAbove50) + Number(m.niftyAbove200)) * 50;
  const themes = feed.themes.length ? (feed.themes.filter((t) => t.state === "leading" || t.state === "emerging").length / feed.themes.length) * 100 : 50;
  return Math.round(Math.max(0, Math.min(100, m.above50 * 0.35 + above200 * 0.25 + trend * 0.2 + themes * 0.2)));
}

const MOODS = [
  { from: 70, key: "xgreed", label: "Extreme greed" },
  { from: 50, key: "greed", label: "Greed" },
  { from: 30, key: "fear", label: "Fear" },
  { from: 0, key: "xfear", label: "Extreme fear" },
] as const;

/** A ¾ ring from red (fear) to green (greed), a soft inner disc, a tapered pointer, the score inside. */
function MoodGauge({ score, label }: { score: number; label: string }) {
  // 0 sits at the bottom-left end of the ring, 100 at the bottom-right: 270° of travel.
  const turn = -135 + (Math.max(0, Math.min(100, score)) / 100) * 270;
  return (
    <div className="mood-gauge" role="img" aria-label={`Market mood ${score} of 100, ${label}`}>
      <div className="mood-ring" />
      {/* Rounded ends on the ring. */}
      <span className="mood-cap start" />
      <span className="mood-cap end" />
      <div className="mood-disc">
        <div className="mood-pointer" style={{ transform: `rotate(${turn}deg)` }}>
          <span />
        </div>
        <div className="mood-readout">
          <strong>{score}</strong>
          <span>{label}</span>
        </div>
      </div>
      <span className="mood-end fear">Fear</span>
      <span className="mood-end greed">Greed</span>
    </div>
  );
}

/** The top of the Themes tab: market mood gauge, with Nifty, breadth and theme counts beside it. */
function MarketMood({ feed, nifty, periodLabel }: { feed: ThemeFeed; nifty: number | null; periodLabel: string }) {
  const m = feed.market;
  // The scanner's five-factor mood when it has one; otherwise worked out here from breadth and themes.
  const scored = m?.mood ?? null;
  const score = scored ? scored.score : moodScore(feed);
  const mood = score == null ? null : MOODS.find((z) => score >= z.from)!;
  const strong = feed.themes.filter((t) => t.state === "leading" || t.state === "emerging").length;
  // Computers have room beside it: show "What's driving it" opened.
  const driversRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (driversRef.current && window.matchMedia("(min-width: 1100px)").matches) driversRef.current.open = true;
  }, []);
  const ema = !m
    ? null
    : m.niftyAbove50 && m.niftyAbove200
      ? "above 50 & 200 EMA"
      : m.niftyAbove200
        ? "below 50, above 200 EMA"
        : m.niftyAbove50
          ? "above 50, below 200 EMA"
          : "below 50 & 200 EMA";
  return (
    <details className={`market-mood ${mood?.key ?? ""}`} open aria-label="Market mood">
      <summary className="mood-summary" onMouseDown={(e) => e.detail > 1 && e.preventDefault()}>
        <span className="mood-title">Market mood</span>
        {mood && score != null && (
          <span className="mood-badge">
            <span className="mood-name">{mood.label}</span>
            <span className="mood-badge-score">{score}</span>
          </span>
        )}
        <ChevronDown className="mood-chevron" size={16} strokeWidth={2} aria-hidden="true" />
      </summary>
      <div className="mood-body">
        {score != null && mood && <MoodGauge score={score} label={mood.label} />}
        <div className="mood-text">
          <ul className="mood-facts">
            <li>
              Nifty 50 {periodLabel} <strong className={`tone-${tone(nifty)}`}>{pct(nifty)}</strong>
              {ema ? <span className="mood-ema"> · {ema}</span> : null}
            </li>
            {m?.above50 != null && (
              <li>
                Breadth <strong>{m.above50}%</strong> &gt; 50<span className="mood-long"> EMA</span>
                {m.above200 != null ? <> · <strong>{m.above200}%</strong> &gt; 200</> : null}
              </li>
            )}
            <li>
              Themes{" "}
              <span className="mood-long">
                <strong>{strong}</strong> of {feed.themes.length} leading or emerging
              </span>
              <span className="mood-short">
                <strong>{strong}</strong>/{feed.themes.length} leading/emerging
              </span>
            </li>
          </ul>
          <p className="mood-asof">
            {shortDate(feed.asOf)}, {feed.status === "confirmed" ? "after the close" : "intraday"}
          </p>
          {scored && (
            <details className="mood-drivers" ref={driversRef}>
              <summary>What&apos;s driving it</summary>
              <ul>
                {MOOD_FACTORS.filter(([k]) => scored.factors[k]).map(([k, label]) => {
                  const f = scored.factors[k]!;
                  return (
                    <li key={k}>
                      <span className="mood-driver-name">{label}</span>
                      <span className="mood-driver-bar" aria-hidden="true">
                        <span style={{ width: `${f.score}%` }} className={f.score >= 70 ? "xgreed" : f.score >= 50 ? "greed" : f.score >= 30 ? "fear" : "xfear"} />
                      </span>
                      <span className="mood-driver-score">{f.score}</span>
                      <span className="mood-driver-detail">{f.detail}</span>
                    </li>
                  );
                })}
              </ul>
            </details>
          )}
        </div>
      </div>
    </details>
  );
}

function ThemeBadges({ theme: t }: { theme: Theme }) {
  const b = t.badges;
  if (!b) return null;
  return (
    <>
      {b.leader && (
        <span className="theme-badge leader" title="Established leader: top 5 on each of the last 3 weeks">
          ★ Leader
        </span>
      )}
      {b.thrust && (
        <span className="theme-badge thrust" title="Breadth thrust: stocks above the 20 EMA went from under 30% to 60%+ within 10 sessions">
          <Zap size={11} strokeWidth={2.25} aria-hidden="true" />
          Thrust
        </span>
      )}
      {b.jumper && (
        <span className="theme-badge jumper" title="Rank jumper: up 8 or more places in 4 weeks from the bottom half">
          ⇧ Jumper
        </span>
      )}
      {b.accum && (
        <span className="theme-badge accum" title="Quiet accumulation: 20+ points more stocks above their 20 EMA in 2 weeks, while the theme still trails Nifty">
          ◔ Accumulating
        </span>
      )}
      {b.highsUp && (
        <span className="theme-badge highs" title="More stocks at new 52-week highs than a week ago">
          ▲ Highs
        </span>
      )}
    </>
  );
}

/** Rank over 12 weeks as a tiny line: up the box is a better rank. */
function RankSpark({ ranks, total }: { ranks: (number | null)[]; total: number }) {
  const pts = ranks.map((r, i) => (r == null ? null : { x: (i / Math.max(1, ranks.length - 1)) * 56 + 2, y: 2 + ((r - 1) / Math.max(1, total - 1)) * 14 }));
  const path = pts
    .filter((p): p is { x: number; y: number } => p != null)
    .map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(" ");
  if (!path) return null;
  const first = ranks.find((r) => r != null);
  const last = [...ranks].reverse().find((r) => r != null);
  const better = first != null && last != null && last < first;
  return (
    <svg className="rank-spark" width="48" height="18" viewBox="0 0 60 18" preserveAspectRatio="none" role="img" aria-label={`Rank over 12 weeks: from ${first ?? "?"} to ${last ?? "?"}`}>
      <title>{`Rank over 12 weeks: #${first ?? "?"} → #${last ?? "?"}`}</title>
      <path d={path} fill="none" stroke={better ? "#227728" : "#a3a9b4"} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function SetupsDrawer({ open, onClose, setups }: { open: boolean; onClose: () => void; setups: Setup[] }) {
  const panel = useRef<HTMLDivElement>(null);
  useModalFocus(open, panel);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  return (
    <div className="drawer" data-open={open} aria-hidden={!open} inert={!open}>
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- Escape closes it; a click on the backdrop is a mouse shortcut */}
      <div className="drawer-scrim" onClick={onClose} />
      <div className="drawer-panel timeline-panel" role="dialog" aria-modal="true" aria-labelledby="setups-title" ref={panel}>
        <div className="drawer-head">
          <div>
            <h2 id="setups-title">Setups in strong themes</h2>
            <p className="rotation-sub">Fresh GDs (no GD Breakout yet) inside Emerging and Leading themes</p>
          </div>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        {open &&
          (setups.length === 0 ? (
            <p className="rotation-empty">No fresh GDs in Emerging or Leading themes right now.</p>
          ) : (
            <div className="theme-stocks-scroll">
              <table className="theme-stocks setups-table">
                <caption className="sr-only">{setups.length} setups</caption>
                <thead>
                  <tr>
                    <th scope="col">Stock</th>
                    <th scope="col">Theme</th>
                    <th scope="col">GD</th>
                    <th scope="col" className="setup-fit">Fit</th>
                    <th scope="col" className="right">
                      RSI
                    </th>
                    <th scope="col" className="right">
                      1W
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {setups.map(({ stock: s, theme }) => (
                    <tr key={s.symbol}>
                      <td>
                        <Link className="theme-symbol" href={chartUrl("NSE", s.symbol)} prefetch={false} onClick={(e) => pickChart(e, "NSE", s.symbol)} title={`Open the ${s.symbol} chart`}>
                          {s.symbol}
                        </Link>
                        <WatchStar demo={isDemo} exchange="NSE" symbol={s.symbol} />
                        <span className="theme-company setup-company">{s.name}</span>
                      </td>
                      <td>
                        <span className="setup-theme">{theme.name}</span>
                        <span className={`state-pill state-${theme.state}`}>{STATE_LABEL[theme.state]}</span>
                      </td>
                      <td className="nowrap">
                        <span className="mark-dot dark" aria-hidden="true" /> {shortDate(s.dot!)}
                      </td>
                      <td className="setup-fit">
                        <StockFit stock={s} />
                      </td>
                      <td className={s.rsi != null && s.rsi >= 55 ? "right num metric-hot" : "right num"}>{s.rsi == null ? "—" : s.rsi.toFixed(1)}</td>
                      <td className={`right num tone-${tone(s.ret.w)}`}>{pct(s.ret.w)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        <p className="rotation-foot">
          A fresh GD is one in the last 10 sessions. Themes are in rank order; within a theme, stocks passing more LuxBoom
          checks come first. For study, not a recommendation.
        </p>
      </div>
    </div>
  );
}

type Early = { stock: ThemeStock; theme: Theme; why: string };

const themeWhy = (t: Theme) => (t.badges?.jumper ? "Rank jumper" : t.badges?.accum ? "Accumulating" : t.state === "emerging" ? "Emerging" : null);

/**
 * Early list: before the GD. Stocks in themes that are just turning (rank jumper, quiet accumulation
 * or Emerging) whose RS line is at or near a 52-week high, with a tight range or drying volume, and no
 * GD Breakout yet. RS-line highs first, then theme strength.
 */
function earlyOf(themes: Theme[]): Early[] {
  const seen = new Set<string>();
  const out: Early[] = [];
  for (const theme of [...themes].sort((a, b) => b.score - a.score)) {
    const why = themeWhy(theme);
    if (!why) continue;
    for (const stock of theme.stocks) {
      const quiet = stock.tight || (stock.volRatio != null && stock.volRatio < 0.8);
      if (!(stock.rsHigh || stock.rsNear) || !quiet || stock.breakout || seen.has(stock.symbol)) continue;
      seen.add(stock.symbol);
      out.push({ stock, theme, why });
    }
  }
  return out.sort((a, b) => Number(!!b.stock.rsHigh) - Number(!!a.stock.rsHigh));
}

function EarlyDrawer({ open, onClose, early }: { open: boolean; onClose: () => void; early: Early[] }) {
  const panel = useRef<HTMLDivElement>(null);
  useModalFocus(open, panel);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  return (
    <div className="drawer" data-open={open} aria-hidden={!open} inert={!open}>
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- Escape closes it; a click on the backdrop is a mouse shortcut */}
      <div className="drawer-scrim" onClick={onClose} />
      <div className="drawer-panel timeline-panel" role="dialog" aria-modal="true" aria-labelledby="early-title" ref={panel}>
        <div className="drawer-head">
          <div>
            <h2 id="early-title">Early list</h2>
            <p className="rotation-sub">Leaders in themes that are just turning, before the breakout</p>
          </div>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        {open &&
          (early.length === 0 ? (
            <p className="rotation-empty">Nothing on the early list right now.</p>
          ) : (
            <div className="theme-stocks-scroll">
              <table className="theme-stocks setups-table">
                <caption className="sr-only">{early.length} stocks on the early list</caption>
                <thead>
                  <tr>
                    <th scope="col">Stock</th>
                    <th scope="col">Theme</th>
                    <th scope="col">Why</th>
                    <th scope="col" className="right early-rsi">
                      RSI
                    </th>
                    <th scope="col" className="right">
                      1W
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {early.map(({ stock: s, theme, why }) => (
                    <tr key={s.symbol}>
                      <td>
                        <Link className="theme-symbol" href={chartUrl("NSE", s.symbol)} prefetch={false} onClick={(e) => pickChart(e, "NSE", s.symbol)} title={`Open the ${s.symbol} chart`}>
                          {s.symbol}
                        </Link>
                        <WatchStar demo={isDemo} exchange="NSE" symbol={s.symbol} />
                        <span className="theme-company setup-company">{s.name}</span>
                      </td>
                      <td>
                        <span className="setup-theme">{theme.name}</span>
                        <span className="early-why theme">{why}</span>
                      </td>
                      <td>
                        <span className="early-reasons">
                          <span className="early-why">{s.rsHigh ? "RS new high" : "RS near high"}</span>
                          {s.tight && <span className="early-why">Tight</span>}
                          {s.volRatio != null && s.volRatio < 0.8 && <span className="early-why">Vol dry-up</span>}
                          {s.dot && <span className="early-why dot">GD</span>}
                        </span>
                      </td>
                      <td className={s.rsi != null && s.rsi >= 55 ? "right num metric-hot early-rsi" : "right num early-rsi"}>{s.rsi == null ? "—" : s.rsi.toFixed(1)}</td>
                      <td className={`right num tone-${tone(s.ret.w)}`}>{pct(s.ret.w)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        <p className="rotation-foot">
          Theme: a rank jumper (up 8+ places in 4 weeks from the bottom half), accumulating (more stocks above their 20 EMA
          while the theme still trails Nifty) or Emerging. Stock: RS line at or within 5% of its 52-week high, with a tight
          10-day range or volume under 0.8× its 50-day average, and no GD Breakout yet. For study, not a recommendation.
        </p>
      </div>
    </div>
  );
}
