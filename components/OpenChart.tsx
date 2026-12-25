"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { loadFeed, loadMe } from "@/lib/client-data";
import { saveList } from "@/lib/chart/list";
import { chartUrl } from "@/lib/chart/url";
import { DEFAULT_LOOKBACK_DAYS } from "@/lib/config";

// The app's splash (it continues the Android splash: same white screen, same logo), then the first stock of
// the latest session's GD Breakout list on the chart. Back from the chart goes to the screener.
export function OpenChart({ demo }: { demo: boolean }) {
  const router = useRouter();
  useEffect(() => {
    // The logo's turn takes this long; a quick list waits for it (the list loads meanwhile).
    const turned = new Promise((r) => setTimeout(r, 900));
    let done = false;
    const go = (to: string) => {
      if (done) return;
      done = true;
      router.replace(to);
    };
    (async () => {
      try {
        const me = await loadMe(demo);
        const exchange = me.exchanges[0] ?? "NSE";
        const { rows } = await loadFeed(demo, exchange, me.lookbackDays || DEFAULT_LOOKBACK_DAYS);
        const breakouts = rows.filter((r) => r.type === "breakout");
        const latest = breakouts.reduce((d, r) => (r.date > d ? r.date : d), "");
        const items = breakouts.filter((r) => r.date === latest).map((r) => ({ exchange: r.exchange, symbol: r.symbol }));
        if (!items.length) return go("/");
        saveList("GD Breakout", items);
        await turned;
        if (done) return;
        // The screener takes this page's place in the history, so Back from the chart leads there.
        // A full load of the chart (the splash stays up until it arrives), so Back loads the screener afresh.
        done = true;
        window.history.replaceState(null, "", "/");
        window.location.assign(chartUrl(items[0].exchange, items[0].symbol));
      } catch {
        go("/");
      }
    })();
    // Never stuck on the splash.
    const t = setTimeout(() => go("/"), 15000);
    return () => clearTimeout(t);
  }, [demo, router]);

  return (
    <main className="splash" aria-label="Opening LuxBoom">
      {/* The logo pops in, its diamond turns once, and soft colours swirl behind it until the chart is ready. */}
      <div className="splash-logo" aria-hidden="true">
        <span className="splash-glow">
          <i />
          <i />
          <i />
          <i />
        </span>
        <svg viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="50" fill="#0e1116" />
          <path d="M50 22.5 77.5 50 50 77.5 22.5 50Z" fill="#fff" />
        </svg>
      </div>
      <p className="splash-name">LuxBoom</p>
    </main>
  );
}
