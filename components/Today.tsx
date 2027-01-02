"use client";

import "./today.css";
import "./coming-up.css";
import { Check, ChevronDown, Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useMemo, useState, type CSSProperties } from "react";
import { pickChart } from "@/components/ChartPicker";
import { IpoCard, ResultsCard } from "@/components/ComingUp";
import { MarketDetails } from "@/components/MarketDetails";
import { PositionSize } from "@/components/PositionSize";
import { findStock } from "@/components/StockFinder";
import { StockLogo } from "@/components/StockLogo";
import { TodayCard as Card } from "@/components/TodayCard";
import { WatchFailed } from "@/components/WatchFailed";
import { useCloses } from "@/lib/chart/mini-load";
import { chartUrl } from "@/lib/chart/url";
import { dayLabel, shortDate } from "@/lib/dates";
import { NEAR_HIGH } from "@/lib/gainers";
import { useLivePrices } from "@/lib/live-prices";
import { doingWell, useListed } from "@/lib/listed";
import { laterThan, quoteOf } from "@/lib/live-shared";
import { moodOf } from "@/lib/mood";
import { todayOpensWith, type StockList } from "@/lib/section";
import { sharedThemes } from "@/lib/theme-tags";
import { setupsOf, type MarketHealth, type Setup, type ThemeFeed } from "@/lib/themes";
import { fetchTodayCounts, healthSentence, risingThemes, themeReason, type TodayCounts } from "@/lib/today";
import type { Exchange, SignalRow } from "@/lib/types";
import { useGainers } from "@/lib/use-gainers";
import { activeList, useWatchlists } from "@/lib/watchlist";

type Props = {
  /** The daily signals of the exchange picked, whatever timeframe the lists are on. */
  rows: SignalRow[];
  scannedAt: string | null;
  loading: boolean;
  today: string;
  exchange: Exchange;
  demo: boolean;
  showThemes: boolean;
  showRs: boolean;
  onList: (list: StockList) => void;
  onThemes: (opens?: "setups") => void;
  onTheme: (id: number) => void;
  onWatch: () => void;
  onGainers: () => void;
  onListed: () => void;
  onSetups: () => void;
  onCalendar: (part: "results" | "ipos", ipo?: string) => void;
};

const SHOWN = 4;
/** Stock cards in a row on computers; two rows that slide on phones. */
const SIX = 6;
const money = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const DAY = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export function Change({ v }: { v: number | null | undefined }) {
  if (v == null) return <span className="td-chg" />; // keeps its place, so the lines stay in a column
  return <span className={v > 0 ? "td-chg up" : v < 0 ? "td-chg down" : "td-chg"}>{`${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(2)}%`}</span>;
}

/** A stock's last two months of closes as a line, coloured by where it ended up. Its place is kept while it loads. */
function Closes({ exchange, symbol, area = false }: { exchange: string; symbol: string; area?: boolean }) {
  const closes = useCloses(exchange, symbol, 42);
  const id = useId();
  if (!closes) return <span className={area ? "td-area" : "td-line"} aria-hidden="true" />;
  const lo = Math.min(...closes);
  const span = Math.max(...closes) - lo || 1;
  const line = closes.map((c, i) => `${i ? "L" : "M"}${((i / (closes.length - 1)) * 100).toFixed(2)} ${(37 - ((c - lo) / span) * 34).toFixed(2)}`).join("");
  const move = (closes[closes.length - 1] / closes[0] - 1) * 100;
  const says = `Last ${closes.length} sessions: ${move < 0 ? "down" : "up"} ${Math.abs(move).toFixed(1)}%`;
  return (
    <svg className={`${area ? "td-area" : "td-line"} ${move < 0 ? "down" : "up"}`} viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label={says}>
      <title>{says}</title>
      {area && (
        <>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="currentColor" stopOpacity="0.32" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
          <path d={`${line}V40H0Z`} fill={`url(#${id})`} />
        </>
      )}
      <path d={line} fill="none" stroke="currentColor" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/** Each list's mark: breakout diamond, green dot, retest triangle, strength star. */
const MARKS: Record<string, string> = {
  breakout: "M12 1.5 22.5 12 12 22.5 1.5 12Z",
  dot: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z",
  rt: "M12 3.2 22 20.5H2Z",
  rs: "m12 1.6 3.2 6.7 7.3 1-5.3 5.1 1.3 7.3-6.5-3.5-6.5 3.5 1.3-7.3-5.3-5.1 7.3-1Z",
};

const CHECKS: [keyof MarketHealth["checks"], string][] = [
  ["highs", "New highs"],
  ["moves", "Up vs down"],
  ["big", "Big movers"],
  ["above50", "Above 50-day"],
  ["stages", "Stages"],
];

/** The ring: one piece per check, the good ones lit; or, with only the mood known, its score of 100. */
function Ring({ good, of, score }: { good: number; of: number; score?: number }) {
  const gap = 5;
  const piece = 100 / of;
  return (
    <span className="td-ring">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        {score != null ? (
          <>
            <circle cx="60" cy="60" r="51" pathLength={100} />
            <circle cx="60" cy="60" r="51" pathLength={100} className="on" strokeDasharray={`${score} 100`} />
          </>
        ) : (
          Array.from({ length: of }, (_, i) => (
            <circle key={i} cx="60" cy="60" r="51" pathLength={100} className={i < good ? "on" : undefined} strokeDasharray={`${piece - gap} 100`} strokeDashoffset={-(i * piece + gap / 2)} style={{ "--i": i } as CSSProperties} />
          ))
        )}
      </svg>
      <span className="td-ring-n">
        <strong>{score ?? good}</strong>
        <span>{score != null ? "of 100" : `of ${of} good`}</span>
      </span>
    </span>
  );
}

const VERDICT = { xgreed: "healthy", greed: "healthy", fear: "mixed", xfear: "weak" } as const;

/** The market in a sentence; a tap shows everything behind it: the five checks, the mood, and the themes. */
function Market({ feed, setups, demo, onTheme }: { feed: ThemeFeed; setups: Setup[]; demo: boolean; onTheme: (id: number) => void }) {
  const [open, setOpen] = useState(() => todayOpensWith.market);
  useEffect(() => {
    todayOpensWith.market = false;
  }, []);
  const health = feed.market?.health;
  const mood = moodOf(feed);
  if (!health && !mood) return null;
  const checks = health ? Object.values(health.checks) : [];
  return (
    <details className={`td-health ${health ? health.verdict.toLowerCase() : VERDICT[mood!.key]}`} open={open} onToggle={(e) => setOpen(e.currentTarget.open)} aria-label="Market health">
      <summary>
        <span className="td-verdict">
          {health ? "The market is" : "Market mood"} <strong>{health ? health.verdict : mood!.label}</strong>
        </span>
        {health && <span className="td-say">{healthSentence(health).split(/(50-day average)/).map((s, i) => (i % 2 ? <span key={i} className="td-keep">{s}</span> : s))}</span>}
        {health ? <Ring good={health.good} of={checks.length} /> : <Ring good={0} of={1} score={mood!.score} />}
        <span className="td-chips">
          {health &&
            // Only the checks that pass; all five are in the details.
            CHECKS.filter(([k]) => health.checks[k]).map(([k, label]) => (
              <span key={k} className="td-chip">
                <Check size={13} strokeWidth={3} aria-hidden="true" />
                {label}
                <span className="sr-only"> good</span>
              </span>
            ))}
          <span className="td-why">
            Details
            <ChevronDown size={16} strokeWidth={2.2} aria-hidden="true" />
          </span>
        </span>
      </summary>
      {open && <MarketDetails feed={feed} setups={setups} demo={demo} onTheme={onTheme} />}
    </details>
  );
}

/** NSE's biggest risers of the session, six at a time; the rest are on their own page. */
function GainersCard({ demo, scannedAt, today, onAll }: { demo: boolean; scannedAt: string | null; today: string; onAll: () => void }) {
  const got = useGainers(demo, scannedAt);
  if (got === null || got?.rows.length === 0) return null;
  const top = got?.rows.slice(0, 6) ?? [];
  return (
    <Card title={!got || got.day === today ? "Today's gainers" : `Gainers on ${shortDate(got.day)}`} className="td-setups td-gain" more={got ? `Top ${got.rows.length}` : undefined} onMore={got ? onAll : undefined}>
      <ul className="td-gains" aria-busy={!got}>
        {!got && Array.from({ length: 6 }, (_, i) => <li key={i} className="td-pick td-gone" aria-hidden="true" />)}
        {top.map((g) => (
          <li key={g.symbol}>
            <Link className="td-pick" href={chartUrl("NSE", g.symbol)} prefetch={false} onClick={(e) => pickChart(e, "NSE", g.symbol)}>
              <span className="td-pick-top">
                <StockLogo symbol={g.symbol} size={28} />
                <span className="td-name">{g.symbol}</span>
              </span>
              <span className="td-price">₹{money.format(g.price)}</span>
              <span className="td-gain-by">
                <Change v={g.change} />
                {g.limit ? <span className="td-note">At limit</span> : (g.high ?? -100) >= NEAR_HIGH && <span className="td-note">Near high</span>}
              </span>
              <Closes exchange="NSE" symbol={g.symbol} area />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** New listings holding up: above their averages and near their high. */
function ListedCard({ demo, onAll }: { demo: boolean; onAll: () => void }) {
  const got = useListed(demo);
  if (got === null || got?.length === 0) return null;
  const top = got ? doingWell(got).slice(0, 6) : [];
  return (
    <Card title="New listings doing well" className="td-setups td-gain" more="View all" onMore={got ? onAll : undefined}>
      {got && !top.length && <p className="td-note">None is doing well just now.</p>}
      <ul className="td-gains" aria-busy={!got}>
        {!got && Array.from({ length: 6 }, (_, i) => <li key={i} className="td-pick td-gone" aria-hidden="true" />)}
        {top.map((l) => (
          <li key={l.symbol}>
            <Link className="td-pick" href={chartUrl("NSE", l.symbol)} prefetch={false} title={l.name} onClick={(e) => pickChart(e, "NSE", l.symbol)}>
              <span className="td-pick-top">
                <StockLogo symbol={l.symbol} size={28} />
                <span className="td-name">{l.symbol}</span>
              </span>
              <span className="td-price">₹{money.format(l.price)}</span>
              <span className="td-gain-by">
                <Change v={l.change} />
              </span>
              <span className="td-note td-why-in">Listed {shortDate(l.date)}</span>
              <Closes exchange="NSE" symbol={l.symbol} area />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** The first page: how the market is, what is new, and where to look, each opening the full list. */
export function Today({ rows, scannedAt, loading, today, exchange, demo, showThemes, showRs, onList, onThemes, onTheme, onWatch, onGainers, onListed, onSetups, onCalendar }: Props) {
  const [feed, setFeed] = useState<ThemeFeed | null | undefined>(undefined);
  const [counts, setCounts] = useState<TodayCounts | null>(null);
  const live = useLivePrices(demo);
  const watch = useWatchlists(demo);

  useEffect(() => {
    if (!showThemes) return;
    let on = true;
    sharedThemes(demo).then(
      (f) => on && setFeed(f),
      () => on && setFeed(null), // the rest of the page still works
    );
    return () => {
      on = false;
    };
  }, [demo, showThemes]);

  useEffect(() => {
    let on = true;
    setCounts(null);
    fetchTodayCounts(exchange, demo).then(
      (c) => on && setCounts(c),
      () => {}, // the rows still open their lists
    );
    return () => {
      on = false;
    };
  }, [exchange, demo]);

  const session = useMemo(() => rows.reduce<string | null>((max, r) => (!max || r.date > max ? r.date : max), null), [rows]);
  const fresh = useMemo(() => rows.filter((r) => r.date === session), [rows, session]);
  const on = (c: TodayCounts["rt"] | undefined) => (c && session ? (c.day >= session ? c.n : 0) : null);
  const breakouts = fresh.filter((r) => r.type === "breakout");
  const isNew: { list: StockList; label: string; n: number | null }[] = [
    { list: "breakout", label: "Breakouts", n: loading ? null : breakouts.length },
    { list: "dot", label: "Green Dots", n: loading ? null : fresh.length - breakouts.length },
    { list: "rt", label: "Retests", n: on(counts?.rt) },
    ...(showRs ? [{ list: "rs" as const, label: "Strength highs", n: on(counts?.rs) }] : []),
  ];

  const themes = useMemo(() => (showThemes ? [...(feed?.themes ?? [])].sort((a, b) => a.rank - b.rank || b.score - a.score) : []), [feed, showThemes]);
  const setups = useMemo(() => setupsOf(themes), [themes]);
  const byTheme = useMemo(() => new Map(themes.flatMap((t) => t.stocks.map((s) => [s.symbol, s] as const))), [themes]);
  // Newer NSE prices over the scan's, as on the lists.
  const quote = (ex: string, symbol: string) => {
    const now = ex === "NSE" && live && laterThan(live, scannedAt) ? quoteOf(live, symbol) : null;
    const s = ex === "NSE" ? byTheme.get(symbol) : undefined;
    return { price: now?.[0] ?? s?.close ?? null, change: now?.[1] ?? s?.ret.d ?? null };
  };

  // The themes gaining strength, in the Themes tab's order; the bar is the same strength (0 to 100) as there.
  const topThemes = useMemo(() => risingThemes(themes).slice(0, SHOWN), [themes]);
  const setupsIn = useMemo(() => setups.reduce((m, s) => m.set(s.theme.id, (m.get(s.theme.id) ?? 0) + 1), new Map<number, number>()), [setups]);

  const list = activeList(watch);
  const signal = (ex: string, symbol: string) => {
    const hit = fresh.filter((r) => r.exchange === ex && r.symbol === symbol);
    return hit.some((r) => r.type === "breakout") ? "Breakout" : hit.length ? "Green Dot" : null;
  };
  // Stocks with something new first; otherwise in the member's own order.
  const watched = (list?.items ?? []).map((i) => ({ ...i, signal: signal(i.exchange, i.symbol) }));
  const watchTop = [...watched.filter((i) => i.signal), ...watched.filter((i) => !i.signal)].slice(0, SHOWN);

  const picks = setups.slice(0, SIX).map(({ stock, theme }) => ({ exchange: "NSE", symbol: stock.symbol, name: stock.name, note: theme.name }));
  const latest = breakouts.slice(0, SIX).map((r) => ({ exchange: r.exchange as string, symbol: r.symbol, name: r.name, note: `Breakout ${dayLabel(r.date, today).toLowerCase()}` }));
  const cards = picks.length ? picks : latest;
  const waiting = showThemes && feed === undefined;

  return (
    <div className="today">
      <div className="td-top">
        <div>
          <p className="td-hello">{greeting()}</p>
          <p className="td-date">
            {DAY.format(new Date(`${today}T00:00:00Z`))}
            {session && session !== today && <>. <span className="td-session">Last session {shortDate(session)}</span></>}
          </p>
        </div>
        <button type="button" className="td-find" onClick={findStock}>
          <Search size={17} strokeWidth={1.75} aria-hidden="true" />
          Search a stock
        </button>
      </div>

      <div className="td-lead" data-solo={feed || waiting ? undefined : ""}>
        {feed ? <Market feed={feed} setups={setups} demo={demo} onTheme={onTheme} /> : waiting ? <div className="td-health td-wait" aria-hidden="true" /> : null}

        <Card title={!session || session === today ? "New today" : `New on ${shortDate(session)}`} className="td-new">
          <ul className="td-rows">
            {isNew.map(({ list: to, label, n }) => (
              <li key={to}>
                <button type="button" className="td-row" onClick={() => onList(to)}>
                  <svg className={`td-mark td-${to}`} viewBox="0 0 24 24" aria-hidden="true">
                    <path d={MARKS[to]} />
                  </svg>
                  <span className="td-name">{label}</span>
                  <span className="td-n">{n ?? <span className="td-none" aria-label="Open the list">…</span>}</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="td-grid" data-cards={showThemes ? 2 : 1}>
        {showThemes && (
          <Card title="Strongest themes" className="td-themes" more={themes.length ? `All ${themes.length}` : "All"} onMore={() => onThemes()}>
            {topThemes.length ? (
              <>
              <p className="td-key">Gaining strength now, with their 1-month move</p>
              <ul className="td-rows">
                {topThemes.map((t, i) => (
                  <li key={t.id}>
                    <button type="button" className="td-row td-bar" title={`Strength ${t.score} of 100, rank ${t.rank} of ${themes.length}`} style={{ "--w": Math.max(6, t.score) / 100, "--i": i } as CSSProperties} onClick={() => onTheme(t.id)}>
                      <span className="td-name">{t.name}</span>
                      <span className="td-note">{themeReason(t, setupsIn.get(t.id) ?? 0)}</span>
                      <Change v={t.ret.m} />
                    </button>
                  </li>
                ))}
              </ul>
              </>
            ) : waiting ? (
              // Blank rows the size of the real ones, so the watch list below isn't pushed down when they arrive.
              <>
                <p className="td-key">Gaining strength now, with their 1-month move</p>
                <ul className="td-rows" aria-label="Loading">
                  {Array.from({ length: SHOWN }, (_, i) => (
                    <li key={i} aria-hidden="true">
                      <span className="td-row td-bar" style={{ "--w": 0 } as CSSProperties}>
                        <span className="td-name">&nbsp;</span>
                        <span className="td-note">&nbsp;</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="td-empty">{themes.length ? "No theme is gaining strength right now." : "Themes show after the next scan."}</p>
            )}
          </Card>
        )}

        <Card title="Your watch list" className="td-watch" more="Open" onMore={onWatch}>
          {watch.failed ? (
            <WatchFailed className="td-empty" />
          ) : watchTop.length ? (
            <ul className="td-rows">
              {watchTop.map((i) => {
                const q = quote(i.exchange, i.symbol);
                return (
                  <li key={`${i.exchange}:${i.symbol}`}>
                    <Link className="td-row" href={chartUrl(i.exchange, i.symbol)} prefetch={false} onClick={(e) => pickChart(e, i.exchange, i.symbol)}>
                      <StockLogo symbol={i.symbol} size={36} />
                      <span className="td-who">
                        <span className="td-name">{i.symbol}</span>
                        <span className="td-note">{i.signal ?? (q.price != null ? `₹${money.format(q.price)}` : i.exchange)}</span>
                      </span>
                      <Closes exchange={i.exchange} symbol={i.symbol} />
                      <Change v={q.change} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="td-empty">{watch.ready ? "Add stocks to your watch list to see them here." : "Loading…"}</p>
          )}
        </Card>
      </div>

      {cards.length > 0 && !waiting && (
        <Card
          className="td-setups td-gain"
          title={picks.length ? "Best setups in strong themes" : "Latest breakouts"}
          more={picks.length ? `All ${setups.length}` : "All"}
          onMore={() => (picks.length ? onSetups() : onList("breakout"))}
        >
          <ul className="td-gains">
            {cards.map((c) => {
              const q = quote(c.exchange, c.symbol);
              const row = fresh.find((r) => r.symbol === c.symbol && r.exchange === c.exchange);
              const price = q.price ?? row?.close ?? null;
              return (
                <li key={`${c.exchange}:${c.symbol}`}>
                  <Link className="td-pick" href={chartUrl(c.exchange, c.symbol)} prefetch={false} onClick={(e) => pickChart(e, c.exchange, c.symbol)}>
                    <span className="td-pick-top">
                      <StockLogo symbol={c.symbol} size={28} />
                      <span className="td-name">{c.symbol}</span>
                    </span>
                    {price != null && <span className="td-price">₹{money.format(price)}</span>}
                    <span className="td-gain-by">
                      <Change v={q.change} />
                    </span>
                    <span className="td-note td-why-in">{c.note}</span>
                    <Closes exchange={c.exchange} symbol={c.symbol} area />
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {/* With the themes, not before: a refresh goes back to its place once the page above is whole. */}
      {!waiting && (
        <div className="td-plan">
          {exchange === "NSE" && (
            <>
              <ResultsCard demo={demo} today={today} mine={list?.items ?? []} onAll={() => onCalendar("results")} />
              <IpoCard demo={demo} today={today} onAll={() => onCalendar("ipos")} onOpen={(symbol) => onCalendar("ipos", symbol)} />
            </>
          )}
          <PositionSize />
        </div>
      )}

      {!waiting && exchange === "NSE" && <ListedCard demo={demo} onAll={onListed} />}

      {/* Last, and only once the cards above it are there, so it isn't pushed down as they arrive. */}
      {!waiting && exchange === "NSE" && <GainersCard demo={demo} scannedAt={scannedAt} today={today} onAll={onGainers} />}
    </div>
  );
}
