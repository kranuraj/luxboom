"use client";

import { Star } from "lucide-react";
import { pop } from "@/lib/motion";
import { canAdd, inWatchlist, MEMBER_LIMIT, toggleItem, useWatchlists } from "@/lib/watchlist";

/** Adds a stock to (or takes it off) the member's watch list. Filled when it's on the list. */
export function WatchStar({ demo, exchange, symbol, size = 15, className = "watch-star" }: { demo: boolean; exchange: string; symbol: string; size?: number; className?: string }) {
  const s = useWatchlists(demo);
  const on = inWatchlist({ exchange, symbol }, s);
  const full = !on && !canAdd(s);
  const label = on ? `Remove ${symbol} from watch list` : full ? `Watch list full (${MEMBER_LIMIT})` : `Add ${symbol} to watch list`;
  return (
    <button
      type="button"
      className={className}
      aria-pressed={on}
      aria-label={label}
      title={label}
      disabled={!s.ready || full}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!on) pop(e.currentTarget.firstElementChild);
        void toggleItem({ exchange, symbol });
      }}
    >
      <Star size={size} strokeWidth={1.8} fill={on ? "currentColor" : "none"} aria-hidden="true" />
    </button>
  );
}
