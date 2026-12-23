"use client";

import { useEffect, useSyncExternalStore } from "react";
import { livePrices } from "@/lib/ask";
import { type LiveQuotes, isPriceTime, laterThan } from "@/lib/live-shared";
import { todayIST } from "@/lib/dates";

// NSE prices every 15 minutes in market hours (scanner/live_prices.py), one copy per browser tab, shared
// by the lists and the chart. Used only for today and only while newer than the scan's own prices, so
// without them (before the SQL is run, a holiday, NSE down) everything shows the scan's prices as before.
const EVERY_MS = 15 * 60_000;
const RETRY_MS = 3 * 60_000;

let current: LiveQuotes | null = null;
let due = 0;
let asking = false;
const listeners = new Set<() => void>();

function set(next: LiveQuotes | null) {
  if (next === current) return;
  current = next;
  listeners.forEach((f) => f());
}

function check(demo: boolean) {
  if (demo) {
    // Sample data has no live prices, unless a test puts some here.
    if (current) return;
    try {
      set(JSON.parse(window.localStorage.getItem("lb_live_sample") ?? "null") as LiveQuotes | null);
    } catch {}
    return;
  }
  const now = Date.now();
  if (current && current.day !== todayIST()) set(null);
  if (asking || document.hidden || now < due || !isPriceTime(new Date(now))) return;
  asking = true;
  livePrices(current?.asOf ?? null)
    .then(
      (r) => {
        if (r && "day" in r && r.day === todayIST()) set(r);
        // The next one: 15 minutes after this one's prices (plus the time it takes to collect them), at a
        // slightly different moment for everyone. Late: ask again in a few minutes.
        const next = (current ? Date.parse(current.asOf) : 0) + EVERY_MS + 2 * 60_000;
        due = Math.max(next, Date.now() + RETRY_MS) + Math.random() * 60_000;
      },
      () => {
        due = Date.now() + RETRY_MS + Math.random() * 60_000;
      },
    )
    .finally(() => (asking = false));
}

/** Today's latest NSE prices, or null. Refreshes itself while the page is being looked at. */
export function useLivePrices(demo: boolean): LiveQuotes | null {
  useEffect(() => {
    const run = () => check(demo);
    run();
    const t = window.setInterval(run, 30_000);
    document.addEventListener("visibilitychange", run);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", run);
    };
  }, [demo]);
  return useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    () => current,
    () => null,
  );
}

/** The prices to show over data from `scannedAt`: null once a scan is as new. */
export function useLiveOver(demo: boolean, exchange: string, scannedAt: string | null | undefined): LiveQuotes | null {
  const live = useLivePrices(demo);
  return live && exchange === "NSE" && laterThan(live, scannedAt) ? live : null;
}
