"use client";

import Link from "next/link";
import { pickChart } from "@/components/ChartPicker";
import { StockLogo } from "@/components/StockLogo";
import { WatchFailed } from "@/components/WatchFailed";
import { WatchStar } from "@/components/WatchStar";
import { publishList } from "@/lib/chart/list";
import { chartUrl } from "@/lib/chart/url";
import { activeList, setActiveList, useWatchlists } from "@/lib/watchlist";
import { useEffect } from "react";

/** Phones: the Watch list section. Stocks are added with the star on any list or chart. */
export function WatchTab({ demo }: { demo: boolean }) {
  const s = useWatchlists(demo);
  const list = activeList(s);
  const items = list?.items ?? [];
  // The chart's next / previous follow this list when a stock is opened from it.
  useEffect(() => publishList("Watch list", items), [items]);
  if (!s.ready) return <div className="skeleton-row" />;
  if (s.failed) return <WatchFailed className="admin-hint" />;
  return (
    <div className="watch-tab">
      {s.lists.length > 1 && (
        <div className="scan-chips" role="group" aria-label="Watch lists">
          {s.lists.map((l) => (
            <button key={l.id} type="button" className="chip" aria-pressed={l.id === list?.id} onClick={() => setActiveList(l.id)}>
              {l.name}
            </button>
          ))}
        </div>
      )}
      {items.length === 0 ? (
        <p className="admin-hint">Your watch list is empty. Tap the star next to any stock to add it here.</p>
      ) : (
        <ul className="watch-rows">
          {items.map((i) => (
            <li key={`${i.exchange}:${i.symbol}`} className="watch-row">
              <Link className="watch-go" href={chartUrl(i.exchange, i.symbol)} prefetch={false} onClick={(e) => pickChart(e, i.exchange, i.symbol)}>
                <StockLogo symbol={i.symbol} size={26} />
                <span className="watch-sym">{i.symbol}</span>
                <span className="watch-ex">{i.exchange}</span>
              </Link>
              <WatchStar demo={demo} exchange={i.exchange} symbol={i.symbol} size={18} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
