"use client";

import { ChartGantt, ChevronDown, ChevronRight, Flame, Info, Rocket, Share2, Sprout } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { ChipMenu } from "@/components/ChipMenu";
import { useListColumns, type ListColumn } from "@/components/ListTools";
import { MapDrawer } from "@/components/ThemeMap";
import { DiamondMark } from "@/components/Marks";
import { ShareDialog, type ShareRequest } from "@/components/ShareDialog";
import { SortToggle } from "@/components/SortToggle";
import { TableLoader } from "@/components/TableLoader";
import { EarlyDrawer, earlyOf, SetupsDrawer } from "@/components/ThemeDrawers";
import { ThemeSearch } from "@/components/ThemeSearch";
import { ThemeStage } from "@/components/ThemeStage";
import { ThemeStocks } from "@/components/ThemeStocks";
import { TimelineDrawer } from "@/components/ThemeTimeline";
import { Reveal, ThemeChart, TrendSpark } from "@/components/ThemeTrend";
import { shortDate } from "@/lib/dates";
import { readKept, useKept, writeKept } from "@/lib/kept";
import { moodOf } from "@/lib/mood";
import { useGlide, useSlide } from "@/lib/motion";
import { themesOpensWith, todayOpensWith, useOnPage } from "@/lib/section";
import { renderThemesImage } from "@/lib/theme-share-image";
import { pct, PERIOD_WORDS, signedNum, tone } from "@/lib/theme-words";
import { FIT_MIN, STATE_HINT, STATE_LABEL, THEME_PERIODS, type Theme, type ThemeFeed, type ThemePeriod, type ThemeState, setupsOf } from "@/lib/themes";
import { fetchThemes } from "@/lib/themes-query";
import "./themes.css";

type Sort = "score" | "rising" | "fit" | "move";

const SORTS: [Sort, string, string][] = [
  ["score", "Strongest", "Highest theme strength first"],
  ["rising", "Rising", "Biggest gain in strength over the last week first"],
  ["fit", "Fit", "Most stocks passing the LuxBoom checklist first"],
  ["move", "Move", "Biggest move over the chosen period first"],
];

const STATES: ThemeState[] = ["emerging", "leading", "fading", "lagging"];

type Column = "state" | "trend" | "rank" | "move" | "return" | "breadth" | "signals" | "fit" | "score";
const COLUMNS: (ListColumn<Column> & { min: number; align?: "right" | "center" })[] = [
  { key: "state", label: "State", hint: "Emerging, Leading, Fading or Lagging, and for how many sessions", w: 128, min: 116, pw: 0, usual: true, phone: true },
  { key: "trend", label: "Trend", hint: "Strength over the last 20 sessions", w: 72, min: 60, pw: 0, usual: true, phone: true },
  { key: "rank", label: "Rank", hint: "The change in a week, and the rank over 12 weeks", w: 104, min: 88, pw: 0, align: "right" },
  { key: "move", label: "Move", hint: "The period's return as a bar", w: 140, min: 96, pw: 0, align: "center" },
  { key: "return", label: "Return", hint: "Over the chosen period, and against Nifty 50", w: 104, min: 88, pw: 0, usual: true, phone: true, align: "right" },
  { key: "breadth", label: "Breadth", hint: "Stocks above their 50-day EMA", w: 108, min: 84, pw: 0, align: "right" },
  { key: "signals", label: "Signals", hint: "Stocks with a GD or GD Breakout in 10 sessions", w: 84, min: 64, pw: 0, align: "center" },
  { key: "fit", label: "Fit", hint: "Stocks passing the LuxBoom checklist", w: 72, min: 52, pw: 0, align: "center" },
  { key: "score", label: "Strength", hint: "0 to 100 against the other themes, and the change in a week", w: 84, min: 70, pw: 0, usual: true, phone: true, align: "right" },
];
const SORTED_BY: Record<Sort, Column> = { score: "score", rising: "score", fit: "fit", move: "return" };

// Kept for the life of the browser tab, like the screener's feeds.
const memory: { feed?: ThemeFeed | null; at?: number } = {};
const FRESH_MS = 2 * 60 * 1000;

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
  const columns = useListColumns<Column>("themes", COLUMNS, { sorted: SORTED_BY[sort] });
  const page = useOnPage();
  const periods = useRef<HTMLDivElement>(null);
  useSlide(periods);
  const list = useRef<HTMLUListElement>(null);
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
  // Today's "See all" opens the page on this drawer.
  useEffect(() => {
    if (!themesOpensWith.setups) return;
    themesOpensWith.setups = false;
    setSetupsOpen(true);
  }, []);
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

  useGlide(list, themes.map((t) => t.id).join());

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

  const top = feed.themes.reduce((a, t) => (t.rank < a.rank ? t : a));
  const riser = feed.themes.reduce((a, t) => (t.score - (t.scoreW ?? t.score) > a.score - (a.scoreW ?? a.score) ? t : a));
  const mood = moodOf(feed);
  const verdict = feed.market?.health?.verdict;
  const shownColumns = COLUMNS.filter((c) => columns.on.has(c.key));
  // Each column gives up its spare room before the table would need to scroll sideways.
  const cols = {
    "--cols": `28px minmax(150px, 1.1fr) ${shownColumns.map((c) => (c.key === "trend" ? `minmax(${c.min}px, 1fr)` : `minmax(${c.min}px, ${c.w}px)`)).join(" ")} 18px`,
    "--min": `calc(${28 + 150 + 18 + 28 + shownColumns.reduce((n, c) => n + c.min, 0)}px + ${shownColumns.length + 2} * var(--gap))`,
  } as CSSProperties;

  const periodLabel = THEME_PERIODS.find(([p]) => p === period)?.[1] ?? "";
  const nifty = feed.nifty?.ret?.[period];

  // What the list's numbers, marks and words mean, tucked behind a small button. On phones it sits beside the
  // tab's title in the top bar, so the buttons below fit on one line.
  const guide = (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- only stops clicks reaching the backdrop, or a mouse shortcut with a keyboard control inside
    <details
      ref={states}
      className="theme-states"
      onToggle={(e) => {
        // Opened low on the screen, the panel would be below it.
        if (e.currentTarget.open) e.currentTarget.querySelector(".theme-guide")?.scrollIntoView({ block: "nearest" });
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && e.currentTarget.open) {
          e.currentTarget.open = false;
          e.currentTarget.querySelector("summary")?.focus();
        }
      }}
    >
      <summary title="How to read this list">
        <Info size={14} strokeWidth={1.75} aria-hidden="true" />
        <span>Guide</span>
      </summary>
      <div className="theme-guide">
        <p>A theme is a group of related stocks, such as Defence or Railways.</p>
        <section>
          <h3>Reading a row</h3>
          <dl className="theme-terms">
            <dt>Number</dt>
            <dd>Rank by strength. 1 is the strongest theme; 44 is much weaker than 4.</dd>
            <dt>State</dt>
            <dd>Where the theme stands (below). “20d” means it has been there for 20 trading days.</dd>
            <dt>Trend</dt>
            <dd>Its strength over the last 20 trading days.</dd>
            <dt>Return</dt>
            <dd>The average change of its stocks over the period chosen at the top. “vs Nifty” is how far that is ahead of or behind Nifty 50.</dd>
            <dt>Strength</dt>
            <dd>0 to 100, compared with the other themes. The small number is the change in a week.</dd>
            <dt><Flame size={14} strokeWidth={2.25} aria-label="Flame" /></dt>
            <dd>Ignition: 3 or more GDs, or 2 or more GD Breakouts, across the theme in the last 5 trading days. An orange dot in a shared picture. It is not a buy call.</dd>
          </dl>
        </section>
        <section>
          <h3>The four states</h3>
          <ul className="theme-legend" aria-label="Theme states">
            {STATES.map((s) => (
              <li key={s}>
                <span className="theme-state" data-state={s}>
                  {STATE_LABEL[s]}
                </span>
                <span className="theme-legend-hint">{STATE_HINT[s]}</span>
              </li>
            ))}
          </ul>
          <p>Themes usually move Emerging → Leading → Fading → Lagging, but can skip or go back.</p>
        </section>
        <section>
          <h3>More columns (add them under Columns)</h3>
          <dl className="theme-terms">
            <dt>Rank</dt>
            <dd>▲3 means up 3 places in a week, ▼5 down 5. The line is the rank over 12 weeks; higher is better.</dd>
            <dt>Move</dt>
            <dd>The return as a bar: green to the right is a rise, red to the left a fall.</dd>
            <dt>Breadth</dt>
            <dd>The share of its stocks above their 50-day average (EMA).</dd>
            <dt>Signals</dt>
            <dd>Stocks with a GD (●) or GD Breakout (◆) in the last 10 trading days.</dd>
            <dt>Fit</dt>
            <dd>{`Stocks passing at least ${FIT_MIN} of 4 checks: EMAs stacked, RSI 55+, ADR above 4%, volume 2× average.`}</dd>
          </dl>
        </section>
        <section>
          <h3>Words under a theme’s name</h3>
          <dl className="theme-terms">
            <dt>Leader</dt>
            <dd>In the top 5 in each of the last 3 weeks.</dd>
            <dt>Thrust</dt>
            <dd>Many of its stocks turned up at once, within 10 days.</dd>
            <dt>Jumper</dt>
            <dd>Up 8 or more places in 4 weeks from the bottom half.</dd>
            <dt>Accumulating</dt>
            <dd>More of its stocks are turning up while it still trails Nifty.</dd>
            <dt>More highs</dt>
            <dd>More of its stocks are at 52-week highs than a week ago.</dd>
          </dl>
        </section>
        <p>For study only, not investment advice. LuxBoom is not registered with SEBI.</p>
      </div>
    </details>
  );

  return (
    <div className="themes">
      <header className="themes-top">
        <div>
          <p className="themes-lead">{top.name} leads the market</p>
          <p className="themes-say">
            {riser.score > (riser.scoreW ?? riser.score) && <span>{riser.name} gained the most strength this week.</span>}
            {page && (verdict || mood) && (
              <button
                type="button"
                className="themes-market"
                onClick={() => {
                  todayOpensWith.market = true;
                  page.go("today");
                }}
              >
                {verdict ? `The market is ${verdict}` : "Market mood"}
                {mood && `, mood ${mood.score}`}
                <ChevronRight size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            )}
          </p>
        </div>
        <div className="segmented theme-periods" role="group" aria-label="Period" ref={periods}>
          {THEME_PERIODS.map(([value, label]) => (
            <button key={value} type="button" aria-pressed={period === value} onClick={() => setPeriod(value)}>
              {label}
            </button>
          ))}
        </div>
      </header>

      <ThemeStage feed={feed} period={period} words={PERIOD_WORDS[period]} onOpen={pickTheme} onFullMap={() => setMapOpen(true)} />

      <div className="theme-tools">
        <ThemeSearch themes={feed.themes} setups={setups} early={early} isAdmin={isAdmin} demo={demo} onTheme={pickTheme} />
        <ChipMenu label="Sort" value={sort} options={SORTS.map(([v, label]) => [v, label])} onChange={setSort} title={SORTS.find(([v]) => v === sort)?.[2]} />
        <SortToggle reversed={reversed} onToggle={() => setReversed((r) => !r)} />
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
        {columns.button}
        {guideSlot ? createPortal(guide, guideSlot) : null}
        <div className="theme-views">
          <button type="button" className="theme-map-button" onClick={() => setSetupsOpen(true)} aria-haspopup="dialog">
            <Sprout size={15} strokeWidth={1.9} aria-hidden="true" />
            Setups <span className="n">{setups.length}</span>
          </button>
          <button type="button" className="theme-map-button" onClick={() => setEarlyOpen(true)} aria-haspopup="dialog">
            <Rocket size={15} strokeWidth={1.9} aria-hidden="true" />
            Early <span className="n">{early.length}</span>
          </button>
          <button type="button" className="theme-map-button" onClick={() => setRotationOpen(true)} aria-haspopup="dialog">
            <ChartGantt size={15} strokeWidth={1.9} aria-hidden="true" />
            Timeline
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
              <Share2 size={15} strokeWidth={1.9} aria-hidden="true" />
              Share
            </button>
          )}
          {guideSlot ? null : guide}
        </div>
        {exchange !== "NSE" && <p className="theme-note">Themes use NSE stocks.</p>}
      </div>

      <div className="theme-table" style={cols}>
        <div className="theme-head" aria-hidden="true">
          <span />
          <span>Theme</span>
          {shownColumns.map((c) => (
            <span key={c.key} className={c.align}>
              {c.key === "return" || c.key === "move" ? `${c.label} ${periodLabel === "Today" ? "today" : periodLabel}` : c.label}
            </span>
          ))}
          <span />
        </div>
        {themes.length === 0 && <p className="theme-none">No theme has an Ignition right now.</p>}
        <ul className="theme-list" ref={list} aria-label={`Themes by ${SORTS.find(([s]) => s === sort)?.[1].toLowerCase()}, ${reversed ? "lowest" : "highest"} first`}>
          {themes.map((t) => (
            <ThemeRow key={t.id} theme={t} period={period} periodLabel={periodLabel} scale={scale} open={open.has(t.id)} onToggle={() => toggle(t.id)} isAdmin={isAdmin} totalThemes={feed.themes.length} on={columns.on} />
          ))}
        </ul>
      </div>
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

function ThemeRow({ theme: t, period, periodLabel, scale, open, onToggle, isAdmin, totalThemes, on }: { theme: Theme; period: ThemePeriod; periodLabel: string; scale: number; open: boolean; onToggle: () => void; isAdmin: boolean; totalThemes: number; on: ReadonlySet<Column> }) {
  const ret = t.ret[period];
  const rs = t.rs[period];
  const panelId = `theme-panel-${t.id}`;
  const change = t.scoreW == null ? null : t.score - t.scoreW;
  const notes = notesOf(t);

  return (
    <li className="theme-item" data-open={open} data-state={t.state} id={`theme-${t.id}`}>
      <button type="button" className="theme-row" aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={onToggle}>
        <span className="theme-place">
          <span className="sr-only">Rank </span>
          {t.rank}
        </span>
        <span className="theme-name">
          <span className="theme-name-line">
            {t.name}
            {t.ignition?.on && <IgnitionBadge ignition={t.ignition} compact />}
          </span>
          <span className="theme-count" title={notes.map(([, hint]) => hint).join("\n") || undefined}>
            {[`${t.count} stocks`, ...notes.map(([label]) => label)].join(" · ")}
          </span>
        </span>
        {on.has("state") && (
          <span className="theme-state" title={STATE_HINT[t.state]}>
            {STATE_LABEL[t.state]}
            {t.stateDays ? <span className="state-days">{t.stateDays}d</span> : null}
          </span>
        )}
        {on.has("trend") && (
          <span className="theme-trend">
            <TrendSpark theme={t} />
          </span>
        )}
        {on.has("rank") && (
          <span className="theme-rank">
            <RankChange theme={t} />
            {t.rankHistory && <RankSpark ranks={t.rankHistory} total={totalThemes} />}
          </span>
        )}
        {on.has("move") && (
          <span className="theme-move">
            <Bar value={ret} scale={scale} />
          </span>
        )}
        {on.has("return") && (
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
        )}
        {on.has("breadth") && (
          <span className="theme-breadth" title="Stocks above their 50-day EMA">
            <span className="theme-chip">
              {t.breadth50}% <span className="theme-chip-unit">&gt; 50 EMA</span>
            </span>
          </span>
        )}
        {on.has("signals") && (
          <span className="theme-signals" title="Stocks with a GD or GD Breakout in the last 10 sessions">
            <Signals theme={t} />
          </span>
        )}
        {on.has("fit") && <FitMeter theme={t} />}
        {on.has("score") && (
          <span className="theme-score" title={change == null ? `Strength ${t.score} of 100` : `Strength ${t.score} of 100, ${signedNum(change, 0)} over the last week`}>
            <span className="sr-only">Strength </span>
            <ScoreChange change={change} />
            {t.score}
          </span>
        )}
        <span className="theme-chevron" aria-hidden="true">
          <ChevronDown size={16} strokeWidth={1.75} />
        </span>
      </button>

      <Reveal open={open}>
        <div className="theme-panel" id={panelId} role="region" aria-label={`${t.name} stocks`}>
          <div className="theme-open">
            <ThemeChart theme={t} total={totalThemes} />
            <div>
              <dl className="theme-panel-stats">
                <div>
                  <dt>Strength</dt>
                  <dd>
                    {t.score} <ScoreChange change={change} />
                  </dd>
                </div>
                <div>
                  <dt>Rank</dt>
                  <dd>
                    {t.rank} <RankChange theme={t} />
                  </dd>
                </div>
                <div>
                  <dt>vs Nifty {periodLabel === "Today" ? "today" : periodLabel}</dt>
                  <dd className={`tone-${tone(rs)}`}>{rs == null ? "—" : signedNum(rs)}</dd>
                </div>
                <div>
                  <dt>Above 50 EMA</dt>
                  <dd>{t.breadth50}%</dd>
                </div>
                <div>
                  <dt>Signals, 10 days</dt>
                  <dd className="theme-panel-signals">
                    <Signals theme={t} />
                  </dd>
                </div>
                <div>
                  <dt>Fit</dt>
                  <dd>{t.fit == null ? "—" : `${t.fit}/${t.count}`}</dd>
                </div>
              </dl>
              {notes.length > 0 && (
                <ul className="theme-panel-tags" aria-label="Worth knowing">
                  {notes.map(([label, hint]) => (
                    <li key={label}>
                      <strong>{label}:</strong> {hint.slice(hint.indexOf(": ") + 2)}
                    </li>
                  ))}
                </ul>
              )}
              {t.timeline && t.timeline.length > 0 && <SignalTimeline timeline={t.timeline} ignition={t.ignition} />}
            </div>
          </div>
          <ThemeStocks theme={t} period={period} periodLabel={periodLabel} />
          {isAdmin && t.missing.length > 0 && (
            <p className="theme-missing">
              Not found on NSE or no data: {t.missing.join(", ")}. Fix the basket in Admin → Themes.
            </p>
          )}
        </div>
      </Reveal>
    </li>
  );
}

function ScoreChange({ change }: { change: number | null }) {
  if (!change) return null;
  return <span className={change > 0 ? "theme-score-change up" : "theme-score-change down"}>{signedNum(change, 0)}</span>;
}

function Signals({ theme: t }: { theme: Theme }) {
  return (
    <>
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
    </>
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

/** What stands out about a theme, in a word and in full. */
function notesOf(t: Theme): [string, string][] {
  const b = t.badges;
  return [
    b?.leader && ["Leader", "Established leader: top 5 on each of the last 3 weeks"],
    b?.thrust && ["Thrust", "Breadth thrust: stocks above the 20 EMA went from under 30% to 60%+ within 10 sessions"],
    b?.jumper && ["Jumper", "Rank jumper: up 8 or more places in 4 weeks from the bottom half"],
    b?.accum && ["Accumulating", "Quiet accumulation: 20+ points more stocks above their 20 EMA in 2 weeks, while the theme still trails Nifty"],
    b?.highsUp && ["More highs", "More highs: more stocks at new 52-week highs than a week ago"],
  ].filter((x): x is [string, string] => Boolean(x));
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
    <svg className={better ? "rank-spark better" : "rank-spark"} width="60" height="18" viewBox="0 0 60 18" preserveAspectRatio="none" role="img" aria-label={`Rank over 12 weeks: from ${first ?? "?"} to ${last ?? "?"}`}>
      <title>{`Rank over 12 weeks: #${first ?? "?"} → #${last ?? "?"}`}</title>
      <path d={path} fill="none" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

