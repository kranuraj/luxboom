"use client";

import "./today.css";
import { ChevronDown, ChevronRight, Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { pickChart } from "@/components/ChartPicker";
import { HealthDetails } from "@/components/MarketHealth";
import { MarketMood } from "@/components/MarketMood";
import { findStock } from "@/components/StockFinder";
import { WatchFailed } from "@/components/WatchFailed";
import { chartUrl } from "@/lib/chart/url";
import { dayLabel, shortDate } from "@/lib/dates";
import { useLivePrices } from "@/lib/live-prices";
import { laterThan, quoteOf } from "@/lib/live-shared";
import { moodOf } from "@/lib/mood";
import { todayOpensWith, type StockList } from "@/lib/section";
import { sharedThemes } from "@/lib/theme-tags";
import { setupsOf, STATE_LABEL, type Setup, type ThemeFeed } from "@/lib/themes";
import { fetchTodayCounts, healthSentence, type TodayCounts } from "@/lib/today";
import type { Exchange, SignalRow } from "@/lib/types";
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
};

const SHOWN = 4;
const money = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const DAY = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function Change({ v }: { v: number | null | undefined }) {
  if (v == null) return null;
  return <span className={v > 0 ? "td-chg up" : v < 0 ? "td-chg down" : "td-chg"}>{`${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(2)}%`}</span>;
}

/** A card with its heading and, on the right, the way to the whole thing. */
function Card({ title, more, onMore, className = "", children }: { title: string; more?: string; onMore?: () => void; className?: string; children: ReactNode }) {
  return (
    <section className={`td-card ${className}`} aria-label={title}>
      <div className="td-head">
        <h2>{title}</h2>
        {onMore && (
          <button type="button" className="td-more" onClick={onMore} aria-label={`${title}: ${more}`}>
            {more}
            <ChevronRight size={14} strokeWidth={2} aria-hidden="true" />
          </button>
        )}
      </div>
      {children}
    </section>
  );
}

const VERDICT = { xgreed: "healthy", greed: "healthy", fear: "mixed", xfear: "weak" } as const;

/** The market in a sentence; a tap shows everything behind it: the five checks, the mood, and four cards. */
function Market({ feed, setups, demo }: { feed: ThemeFeed; setups: Setup[]; demo: boolean }) {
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
        {health && <span className="td-say">{healthSentence(health)}</span>}
        <span className="td-checks">
          {health ? (
            <>
              <span className="td-dashes" aria-hidden="true">
                {checks.map((_, i) => (
                  <i key={i} className={i < health.good ? "on" : undefined} />
                ))}
              </span>
              {health.good} of {checks.length}
              <span className="td-long">checks good</span>
            </>
          ) : (
            `${mood!.score} of 100`
          )}
          <ChevronDown size={16} strokeWidth={2} aria-hidden="true" />
        </span>
      </summary>
      {health && <HealthDetails health={health} asOf={feed.asOf} />}
      {open && <MarketMood feed={feed} setups={setups} demo={demo} />}
    </details>
  );
}

/** The first page: how the market is, what is new, and where to look, each opening the full list. */
export function Today({ rows, scannedAt, loading, today, exchange, demo, showThemes, showRs, onList, onThemes, onTheme, onWatch }: Props) {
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

  const list = activeList(watch);
  const signal = (ex: string, symbol: string) => {
    const hit = fresh.filter((r) => r.exchange === ex && r.symbol === symbol);
    return hit.some((r) => r.type === "breakout") ? "Breakout" : hit.length ? "Green Dot" : null;
  };
  // Stocks with something new first; otherwise in the member's own order.
  const watched = (list?.items ?? []).map((i) => ({ ...i, signal: signal(i.exchange, i.symbol) }));
  const watchTop = [...watched.filter((i) => i.signal), ...watched.filter((i) => !i.signal)].slice(0, SHOWN);

  const picks = setups.slice(0, SHOWN).map(({ stock, theme }) => ({ exchange: "NSE", symbol: stock.symbol, name: stock.name, note: theme.name }));
  const latest = breakouts.slice(0, SHOWN).map((r) => ({ exchange: r.exchange as string, symbol: r.symbol, name: r.name, note: `Breakout ${dayLabel(r.date, today).toLowerCase()}` }));
  const cards = picks.length ? picks : latest;
  const waiting = showThemes && feed === undefined;

  return (
    <div className="today">
      <div className="td-top">
        <div>
          <p className="td-hello">{greeting()}</p>
          <p className="td-date">
            {DAY.format(new Date(`${today}T00:00:00Z`))}
            {session && session !== today && `. Last session ${shortDate(session)}`}
          </p>
        </div>
        <button type="button" className="td-find" onClick={findStock}>
          <Search size={17} strokeWidth={1.75} aria-hidden="true" />
          Search a stock
        </button>
      </div>

      {feed ? <Market feed={feed} setups={setups} demo={demo} /> : waiting ? <div className="td-health td-wait" aria-hidden="true" /> : null}

      <div className="td-grid" data-cards={showThemes ? 3 : 2}>
        <Card title={!session || session === today ? "New today" : `New on ${shortDate(session)}`} className="td-new">
          <ul className="td-rows">
            {isNew.map(({ list: to, label, n }) => (
              <li key={to}>
                <button type="button" className="td-row" onClick={() => onList(to)}>
                  <span className="td-name">{label}</span>
                  <span className="td-n">{n ?? <span className="td-none" aria-label="Open the list">…</span>}</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>

        {showThemes && (
          <Card title="Strongest themes" more={themes.length ? `All ${themes.length}` : "All"} onMore={() => onThemes()}>
            {themes.length ? (
              <ul className="td-rows">
                {themes.slice(0, SHOWN).map((t) => (
                  <li key={t.id}>
                    <button type="button" className="td-row" onClick={() => onTheme(t.id)}>
                      <span className="td-name">{t.name}</span>
                      <span className="td-note">{STATE_LABEL[t.state]}</span>
                      <Change v={t.ret.d} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="td-empty">{waiting ? "Loading…" : "Themes show after the next scan."}</p>
            )}
          </Card>
        )}

        <Card title="Your watch list" more="Open" onMore={onWatch}>
          {watch.failed ? (
            <WatchFailed className="td-empty" />
          ) : watchTop.length ? (
            <ul className="td-rows">
              {watchTop.map((i) => (
                <li key={`${i.exchange}:${i.symbol}`}>
                  <Link className="td-row" href={chartUrl(i.exchange, i.symbol)} prefetch={false} onClick={(e) => pickChart(e, i.exchange, i.symbol)}>
                    <span className="td-name">{i.symbol}</span>
                    {i.signal && <span className="td-note">{i.signal}</span>}
                    <Change v={quote(i.exchange, i.symbol).change} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="td-empty">{watch.ready ? "Tap the star beside any stock to keep an eye on it here." : "Loading…"}</p>
          )}
        </Card>
      </div>

      {cards.length > 0 && !waiting && (
        <Card
          title={picks.length ? "Best setups in strong themes" : "Latest breakouts"}
          more={picks.length ? `All ${setups.length}` : "All"}
          onMore={() => (picks.length ? onThemes("setups") : onList("breakout"))}
        >
          <ul className="td-picks">
            {cards.map((c) => {
              const q = quote(c.exchange, c.symbol);
              const row = fresh.find((r) => r.symbol === c.symbol && r.exchange === c.exchange);
              const price = q.price ?? row?.close ?? null;
              return (
                <li key={`${c.exchange}:${c.symbol}`}>
                  <Link className="td-pick" href={chartUrl(c.exchange, c.symbol)} prefetch={false} onClick={(e) => pickChart(e, c.exchange, c.symbol)}>
                    <span className="td-name">{c.symbol}</span>
                    <span className="td-note">{c.note}</span>
                    <span className="td-price">
                      {price != null && <span>₹{money.format(price)}</span>}
                      <Change v={q.change} />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
