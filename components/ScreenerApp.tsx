"use client";

import { Info } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Screener } from "@/components/Screener";
import { TableLoader } from "@/components/TableLoader";
import { SiteFooter } from "@/components/SiteFooter";
import { CopyGuard } from "@/components/CopyGuard";
import { InstallPrompt } from "@/components/InstallPrompt";
import { PinnedHead } from "@/components/PinnedHead";
import { TopBar } from "@/components/TopBar";
import { freshnessNote, StaleNotice, UpdateClock } from "@/components/UpdateClock";
import { cache, FRESH_MS, loadFeed, loadMe, loadWeeklyFeed, type Feed, type Me } from "@/lib/client-data";
import { DEFAULT_LOOKBACK_DAYS } from "@/lib/config";
import { shortDate } from "@/lib/dates";
import type { Exchange, Timeframe } from "@/lib/types";

type Props = {
  exchange: Exchange;
  today: string;
  demo: boolean;
};

const other = (ex: Exchange): Exchange => (ex === "NSE" ? "BSE" : "NSE");

/** The address with a new exchange, keeping the open tab (?tab=…). */
function withExchange(ex: Exchange) {
  const params = new URLSearchParams(window.location.search);
  params.set("ex", ex);
  return `/?${params.toString()}`;
}

/** Daily unless the address says ?tf=w. */
function timeframeFromUrl(): Timeframe {
  if (typeof window === "undefined") return "D";
  return new URLSearchParams(window.location.search).get("tf") === "w" ? "W" : "D";
}

/** Demo only: ?guard=1 shows the member copy protection (the demo viewer is an admin). */
function guardPreview() {
  return typeof window !== "undefined" && new URLSearchParams(window.location.search).get("guard") === "1";
}

export function ScreenerApp(props: Props) {
  const { today, demo } = props;
  const [exchange, setExchange] = useState<Exchange>(props.exchange);
  const [timeframe, setTimeframe] = useState<Timeframe>("D");
  const [weekly, setWeekly] = useState(cache.weekly);
  const [weeklyError, setWeeklyError] = useState(false);
  const [me, setMe] = useState<Me | undefined>(cache.me);
  const [feeds, setFeeds] = useState(cache.feeds);
  const [loading, setLoading] = useState<Exchange | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef<Partial<Record<Exchange, Promise<void>>>>({});
  const meRef = useRef<Promise<Me> | null>(null);

  const getMe = useCallback(() => {
    if (cache.me) return Promise.resolve(cache.me);
    meRef.current ??= loadMe(demo).then(
      (m) => {
        // New terms published: agree first (the set-up page shows them).
        if (m.termsOutdated) window.location.assign("/welcome");
        cache.me = m;
        setMe(m);
        return m;
      },
      (e) => {
        meRef.current = null; // try again next time
        throw e;
      },
    );
    return meRef.current;
  }, [demo]);

  const load = useCallback(
    (ex: Exchange, { quiet = false } = {}) => {
      if (inFlight.current[ex]) return inFlight.current[ex]!;
      if (!quiet) setLoading(ex);
      const task = (async () => {
        try {
          const m = await getMe();
          // The admin switched this exchange off: move to one that is on.
          if (!m.exchanges.includes(ex)) {
            const on = m.exchanges[0];
            setExchange(on);
            window.history.replaceState(null, "", withExchange(on));
            delete inFlight.current[ex];
            setLoading((l) => (l === ex ? null : l));
            if (!cache.feeds[on]) await load(on, { quiet });
            return;
          }
          // The newest signals show as soon as they arrive (unless a full list is already on screen).
          const feed = await loadFeed(demo, ex, m.lookbackDays, (rows) => {
            if (cache.feeds[ex]) return;
            setFeeds((f) => (f[ex] ? f : { ...f, [ex]: { rows, meta: null, at: 0 } }));
          });
          cache.feeds = { ...cache.feeds, [ex]: feed };
          setFeeds(cache.feeds);
          setError(null);
        } catch (e) {
          // The database's own reason, so a failure can be told apart from a bad connection.
          const why = (e as { message?: string; code?: string } | null)?.message ?? "";
          const code = (e as { code?: string } | null)?.code;
          console.error(`load ${ex}:`, e);
          if (!quiet) setError(`Couldn't load ${ex}. Check your connection and try again.${why ? ` (${code ? `${code}: ` : ""}${why.slice(0, 140)})` : ""}`);
        } finally {
          delete inFlight.current[ex];
          setLoading((l) => (l === ex ? null : l));
        }
      })();
      inFlight.current[ex] = task;
      return task;
    },
    [demo, getMe],
  );

  // First visit: load this exchange, then the other one in the background so switching is instant.
  // Returning from another page: show what's in memory at once and refresh it quietly if it's old.
  useEffect(() => {
    void getMe();
    const current = cache.feeds[props.exchange];
    const stale = (f?: Feed) => !f || Date.now() - f.at > FRESH_MS;
    const first = stale(current) ? load(props.exchange, { quiet: Boolean(current) }) : Promise.resolve();
    void first.then(async () => {
      const m = await getMe();
      const next = other(props.exchange);
      if (m.exchanges.includes(next) && stale(cache.feeds[next])) void load(next, { quiet: true });
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const switchTo = (ex: Exchange) => {
    if (ex === exchange) return;
    setExchange(ex);
    setError(null);
    window.history.replaceState(null, "", withExchange(ex));
    if (!feeds[ex]) void load(ex);
  };

  const dropOther = () => {
    cache.feeds = { [exchange]: cache.feeds[exchange] };
    setFeeds(cache.feeds);
    // Weekly signals are read again with the next settings (the effect above reloads them).
    cache.weekly = {};
  };

  const reload = () => {
    // Re-read settings and terms too, in case the admin changed them since this tab opened.
    cache.me = undefined;
    meRef.current = null;
    dropOther();
    void load(exchange);
  };

  // At each scheduled update time, quietly pick up the new data. Each browser waits a random
  // 0–2 minutes so members don't all hit the database in the same second.
  // Settings and terms are read again too, in case the admin changed them. Scheduled scans can run
  // late, so if nothing new has arrived, look once more 10 minutes later.
  const onDue = () => {
    const before = cache.feeds[exchange]?.meta?.updatedAt;
    const refresh = () => {
      cache.me = undefined;
      meRef.current = null;
      dropOther();
      return load(exchange, { quiet: true });
    };
    window.setTimeout(() => {
      void refresh().then(() => {
        if (cache.feeds[exchange]?.meta?.updatedAt === before) window.setTimeout(() => void refresh(), 10 * 60_000);
      });
    }, Math.random() * 120_000);
  };

  // The weekly timeframe: read from the address once the page is in the browser.
  useEffect(() => {
    setTimeframe(timeframeFromUrl());
  }, []);

  const changeTimeframe = (tf: Timeframe) => {
    setTimeframe(tf);
    const params = new URLSearchParams(window.location.search);
    if (tf === "W") params.set("tf", "w");
    else params.delete("tf");
    const qs = params.toString();
    window.history.replaceState(null, "", qs ? `/?${qs}` : "/");
  };

  // Weekly signals load the first time they're needed for an exchange, then stay in memory.
  useEffect(() => {
    if (timeframe !== "W" || !me) return;
    const have = cache.weekly[exchange];
    if (have && Date.now() - have.at < FRESH_MS) return;
    let live = true;
    setWeeklyError(false);
    loadWeeklyFeed(demo, exchange, me.lookbackDays).then(
      (f) => {
        cache.weekly = { ...cache.weekly, [exchange]: f };
        if (live) setWeekly(cache.weekly);
      },
      () => live && setWeeklyError(true),
    );
    return () => {
      live = false;
    };
  }, [timeframe, exchange, me, demo]);

  const daily = feeds[exchange];
  const holidayDays = useMemo(() => (me?.holidays ?? []).map((h) => h.day), [me]);
  const holidayToday = (me?.holidays ?? []).find((h) => h.day === today);
  const feed = timeframe === "W" ? weekly[exchange] : daily;
  const session = useMemo(
    () => (feed ? feed.rows.reduce<string | null>((max, r) => (!max || r.date > max ? r.date : max), null) : null),
    [feed],
  );

  return (
    <>
      <InstallPrompt demo={demo} />
      <PinnedHead />
      <CopyGuard active={demo ? guardPreview() : Boolean(me) && !me?.isAdmin} label={me?.viewer?.email ?? me?.viewer?.name ?? "LuxBoom member"} />
      <TopBar
        exchange={exchange}
        onExchange={switchTo}
        exchanges={me?.exchanges}
        isAdmin={Boolean(me?.isAdmin)}
        viewer={me?.viewer ?? null}
        demo={demo}
        menuNote={freshnessNote(daily?.meta ?? null)}
        onReload={reload}
        reloading={loading === exchange}
      >
        <UpdateClock meta={daily?.meta ?? null} onDue={onDue} exchangesOn={me?.exchanges.length ?? 2} holidays={holidayDays} />
      </TopBar>
      <main className="wrap">
        {demo && (
          <p className="notice">
            <Info size={15} strokeWidth={1.75} aria-hidden="true" />
            Sample data, not real signals. Connect Supabase to show live results.
          </p>
        )}
        {error && (
          <p className="notice" role="alert">
            <Info size={15} strokeWidth={1.75} aria-hidden="true" />
            {error}
          </p>
        )}
        {weeklyError && timeframe === "W" && (
          <p className="notice" role="alert">
            <Info size={15} strokeWidth={1.75} aria-hidden="true" />
            Couldn&apos;t load the weekly signals. They appear after the next scan; ask the admin if this keeps happening.
          </p>
        )}
        {holidayToday && (
          <p className="notice" role="status">
            <Info size={15} strokeWidth={1.75} aria-hidden="true" />
            Market closed today{holidayToday.name ? ` for ${holidayToday.name}` : ""}. Showing the latest data
            {session ? `, from ${shortDate(session)}` : ""}.
          </p>
        )}
        {!demo && !error && <StaleNotice meta={daily?.meta ?? null} holidays={holidayDays} />}
        {me || daily ? (
          <Screener
            loading={!feed && !(timeframe === "W" && weeklyError)}
            timeframe={timeframe}
            onTimeframe={changeTimeframe}
            rows={feed?.rows ?? []}
            today={today}
            session={session}
            lookbackDays={me?.lookbackDays ?? DEFAULT_LOOKBACK_DAYS}
            canShare={Boolean(me?.isAdmin)}
            showThemes={Boolean(me?.isAdmin || me?.themesVisible)}
            showRs={Boolean(me?.isAdmin || me?.rsVisible)}
            rsBenchmarkName={me?.rsBenchmark.name}
            isAdmin={Boolean(me?.isAdmin)}
            demo={demo}
            exchange={exchange}
          />
        ) : (
          <TableLoader label="Loading" />
        )}
        <SiteFooter className="page-footer" />
      </main>
    </>
  );
}
