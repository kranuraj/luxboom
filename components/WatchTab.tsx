"use client";

import { Star } from "lucide-react";
import Link from "next/link";
import { pickChart } from "@/components/ChartPicker";
import { ScanPicker } from "@/components/ScanPicker";
import { findStock } from "@/components/StockFinder";
import { StockLogo } from "@/components/StockLogo";
import { WatchFailed } from "@/components/WatchFailed";
import { WatchStar } from "@/components/WatchStar";
import { publishList } from "@/lib/chart/list";
import { chartUrl } from "@/lib/chart/url";
import { activeList, setActiveList, useWatchlists } from "@/lib/watchlist";
import { useEffect } from "react";
import { FlagTag } from "@/components/FlagTag";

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
      {s.lists.length > 1 && <ScanPicker label="Watch lists" items={s.lists} value={list?.id ?? null} onPick={setActiveList} />}
      {items.length === 0 ? (
        <div className="watch-empty">
          <Star size={28} strokeWidth={1.6} aria-hidden="true" />
          <h2>Your watch list is empty</h2>
          <p>Tap the star next to any stock and it shows up here.</p>
          <Link className="button primary" href="/?tab=breakout">
            See today&apos;s breakouts
          </Link>
          <button type="button" className="button" onClick={findStock}>
            Search a stock
          </button>
        </div>
      ) : (
        <ul className="watch-rows">
          {items.map((i) => (
            <li key={`${i.exchange}:${i.symbol}`} className="watch-row">
              <Link className="watch-go" href={chartUrl(i.exchange, i.symbol)} prefetch={false} onClick={(e) => pickChart(e, i.exchange, i.symbol)}>
                <StockLogo symbol={i.symbol} size={26} />
                <span className="watch-sym">{i.symbol}</span>
                <FlagTag exchange={i.exchange} symbol={i.symbol} />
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
