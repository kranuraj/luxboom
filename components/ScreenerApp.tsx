"use client";

import { Info } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Screener } from "@/components/Screener";
import { TopBar } from "@/components/TopBar";
import { freshnessNote, UpdateClock } from "@/components/UpdateClock";
import { sampleMeta, sampleRows } from "@/lib/sample";
import { fetchExchange } from "@/lib/signals-query";
import { createClient } from "@/lib/supabase/client";
import type { Exchange, FeedMeta, SignalRow, Viewer } from "@/lib/types";

type Feed = { rows: SignalRow[]; meta: FeedMeta | null };

type Props = {
  exchange: Exchange;
  rows: SignalRow[];
  meta: FeedMeta | null;
  lookbackDays: number;
  since: string;
  today: string;
  demo: boolean;
  isAdmin: boolean;
  viewer: Viewer | null;
};

const other = (ex: Exchange): Exchange => (ex === "NSE" ? "BSE" : "NSE");

export function ScreenerApp(props: Props) {
  const { lookbackDays, since, today, demo, isAdmin, viewer } = props;
  const [exchange, setExchange] = useState<Exchange>(props.exchange);
  const [feeds, setFeeds] = useState<Partial<Record<Exchange, Feed>>>({
    [props.exchange]: { rows: props.rows, meta: props.meta },
  });
  const [loading, setLoading] = useState<Exchange | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef<Partial<Record<Exchange, Promise<void>>>>({});

  const load = useCallback(
    (ex: Exchange, { quiet = false } = {}) => {
      if (inFlight.current[ex]) return inFlight.current[ex]!;
      if (!quiet) setLoading(ex);
      const task = (async () => {
        try {
          const feed: Feed = demo
            ? { rows: sampleRows(ex, lookbackDays), meta: sampleMeta() }
            : await fetchExchange(createClient(), ex, since);
          setFeeds((f) => ({ ...f, [ex]: feed }));
          setError(null);
        } catch {
          if (!quiet) setError(`Couldn't load ${ex}. Check your connection and try again.`);
        } finally {
          delete inFlight.current[ex];
          setLoading((l) => (l === ex ? null : l));
        }
      })();
      inFlight.current[ex] = task;
      return task;
    },
    [demo, lookbackDays, since],
  );

  // Load the other exchange in the background so switching is instant.
  useEffect(() => {
    const id = window.setTimeout(() => {
      if (!feeds[other(props.exchange)]) void load(other(props.exchange), { quiet: true });
    }, 1200);
    return () => window.clearTimeout(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const switchTo = (ex: Exchange) => {
    if (ex === exchange) return;
    setExchange(ex);
    setError(null);
    window.history.replaceState(null, "", `/?ex=${ex}`);
    if (!feeds[ex]) void load(ex);
  };

  const reload = () => {
    setFeeds((f) => ({ [exchange]: f[exchange] }));
    void load(exchange);
  };

  // At each scheduled update time, quietly pick up the new data.
  const onDue = () => {
    setFeeds((f) => ({ [exchange]: f[exchange] }));
    void load(exchange, { quiet: true });
  };

  const feed = feeds[exchange];
  const session = useMemo(
    () => (feed ? feed.rows.reduce<string | null>((max, r) => (!max || r.date > max ? r.date : max), null) : null),
    [feed],
  );

  return (
    <>
      <TopBar
        exchange={exchange}
        onExchange={switchTo}
        isAdmin={isAdmin}
        viewer={viewer}
        menuNote={freshnessNote(feed?.meta ?? null)}
        demo={demo}
        onReload={reload}
        reloading={loading === exchange}
      >
        <UpdateClock meta={feed?.meta ?? null} onDue={onDue} />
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
        {feed ? (
          <Screener rows={feed.rows} today={today} session={session} lookbackDays={lookbackDays} />
        ) : (
          <div className="loading" aria-busy="true" aria-live="polite">
            <span className="sr-only">Loading {exchange} stocks</span>
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="skeleton-row" />
            ))}
          </div>
        )}
        <footer className="footer">
          <span>Signals confirm at the daily close. Not investment advice.</span>
          <span>© LuxBro</span>
        </footer>
      </main>
    </>
  );
}
