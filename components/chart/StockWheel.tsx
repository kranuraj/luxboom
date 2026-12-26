"use client";

import { useEffect, useRef, useState } from "react";
import type { ChartListItem } from "@/lib/chart/list";

/** Row height (px): the footer shows the middle row whole and half of the rows above and below. */
const ROW = 28;
const SETTLE_MS = 220;

type Props = {
  items: ChartListItem[];
  /** Index of the stock on screen (−1 when it isn't in a list). */
  at: number;
  symbol: string;
  listName: string | null;
  onGo: (item: ChartListItem) => void;
  /** The wheel is on its way to this one: its chart can start loading during the glide. */
  onPeek?: (item: ChartListItem) => void;
  onOpenList: () => void;
  listOpen: boolean;
  /** The tap works without a list too (the stock wheel opens the search). */
  alwaysOpen?: boolean;
  /** What the rows are, for screen readers ("stock", "timeframe"). */
  noun?: string;
  /** Widest the wheel may be (CSS length); longer names fade out on the right. */
  maxWidth?: string;
  className?: string;
  /** What tapping the middle row does, for screen readers. */
  openLabel?: string;
};

/**
 * The footer's stock picker, like TradingView's: the names follow the finger while swiping, the
 * one in the middle grows and the others fade, and on release it settles on the next stock.
 */
export function StockWheel({ items, at, symbol, listName, onGo, onPeek, onOpenList, listOpen, alwaysOpen = false, noun = "stock", maxWidth = "40vw", className, openLabel = "Show the list" }: Props) {
  const [offset, setOffset] = useState(0);
  const [settling, setSettling] = useState(false);
  const start = useRef<{ y: number; t: number } | null>(null);
  const moved = useRef(false);
  const timer = useRef<number | null>(null);

  useEffect(() => () => void (timer.current && window.clearTimeout(timer.current)), []);

  // The chart swaps stocks and timeframes in place (no page reload), so the wheel must settle back
  // to rest itself once the new one is on screen; otherwise it stays "mid-glide" and ignores swipes.
  const current = at >= 0 ? `${items[at]?.exchange}:${items[at]?.symbol}` : symbol;
  useEffect(() => {
    if (timer.current) window.clearTimeout(timer.current);
    setSettling(false);
    setOffset(0);
  }, [current]);

  const has = (k: number) => at >= 0 && at + k >= 0 && at + k < items.length;
  // Five rows (two each side) so the wheel never runs empty mid-swipe.
  const rows = [-2, -1, 0, 1, 2].map((k) => ({ k, item: at >= 0 ? (has(k) ? items[at + k] : null) : k === 0 ? { exchange: "", symbol } : null }));
  const longest = Math.max(symbol.length, ...rows.map((r) => r.item?.symbol.length ?? 0));

  /** Glides one row up (+1, next) or down (−1, previous), then opens that stock. */
  const settle = (dir: 1 | -1) => {
    if (!has(dir) || settling) return;
    setSettling(true);
    setOffset(-dir * ROW);
    onPeek?.(items[at + dir]);
    timer.current = window.setTimeout(() => {
      onGo(items[at + dir]);
      // If the switch doesn't happen (say, no data for that stock), don't stay stuck.
      timer.current = window.setTimeout(() => {
        setSettling(false);
        setOffset(0);
      }, 2500);
    }, SETTLE_MS);
  };

  const onTouchStart = (e: React.TouchEvent) => {
    if (settling || at < 0) return;
    start.current = { y: e.touches[0].clientY, t: e.timeStamp };
    moved.current = false;
  };
  const onTouchMove = (e: React.TouchEvent) => {
    if (!start.current) return;
    let dy = e.touches[0].clientY - start.current.y;
    if (Math.abs(dy) > 4) moved.current = true;
    // Past the ends of the list it only gives a little (rubber band).
    if ((dy < 0 && !has(1)) || (dy > 0 && !has(-1))) dy = dy / 4;
    setOffset(Math.max(-ROW * 1.4, Math.min(ROW * 1.4, dy)));
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (!start.current) return;
    const dy = e.changedTouches[0].clientY - start.current.y;
    const speed = Math.abs(dy) / Math.max(1, e.timeStamp - start.current.t);
    start.current = null;
    // A plain tap: leave it to the row's click (next / previous, or the list).
    if (!moved.current) return;
    // Far enough, or a quick flick.
    if ((dy < -ROW / 2 || (dy < -6 && speed > 0.35)) && has(1)) settle(1);
    else if ((dy > ROW / 2 || (dy > 6 && speed > 0.35)) && has(-1)) settle(-1);
    else {
      setSettling(true);
      setOffset(0);
      timer.current = window.setTimeout(() => setSettling(false), SETTLE_MS);
    }
  };

  return (
    <div
      className={className ? `ct-wheel ${className}` : "ct-wheel"}
      style={{ width: `min(calc(${(longest * 1.1).toFixed(1)}ch + 14px), ${maxWidth})` }}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchEnd}
      role="group"
      aria-label={listName ? `${listName}: ${at + 1} of ${items.length}` : "Stock"}
    >
      {rows.map(({ k, item }) => {
        if (!item) return null;
        const y = k * ROW + offset;
        const t = Math.min(1, Math.abs(y) / ROW);
        const style: React.CSSProperties = {
          // Same size on every row (as TradingView's): the middle one bright, the others dimmer.
          // translate3d + will-change: the glide runs on the graphics chip (smooth on phones).
          transform: `translate3d(0, ${y}px, 0)`,
          willChange: "transform, opacity",
          opacity: Math.max(0, 1 - 0.4 * t - (Math.abs(y) > ROW ? 0.6 * (Math.abs(y) / ROW - 1) : 0)),
          transition: settling ? `transform ${SETTLE_MS}ms cubic-bezier(.2,.8,.2,1), opacity ${SETTLE_MS}ms` : "none",
        };
        if (k === 0) {
          return (
            <button
              key={`${k}:${item.symbol}`}
              type="button"
              className="ct-wheel-row now"
              style={style}
              aria-haspopup="dialog"
              aria-expanded={listOpen}
              aria-label={listName ? `${symbol}, ${at + 1} of ${items.length} in ${listName}. ${openLabel}` : alwaysOpen ? `${symbol}. ${openLabel}` : symbol}
              disabled={!listName && !alwaysOpen}
              onClick={() => !moved.current && onOpenList()}
            >
              {item.symbol}
            </button>
          );
        }
        const near = Math.abs(k) === 1;
        return (
          <button
            key={`${k}:${item.symbol}`}
            type="button"
            className="ct-wheel-row"
            style={style}
            tabIndex={near ? 0 : -1}
            aria-hidden={near ? undefined : true}
            aria-label={near ? `${k < 0 ? "Previous" : "Next"}${noun === "stock" ? "" : ` ${noun}`}: ${item.symbol}` : undefined}
            onClick={() => !moved.current && settle(k < 0 ? -1 : 1)}
          >
            {item.symbol}
          </button>
        );
      })}
      {at >= 0 && !has(-1) && <span className="sr-only">No previous {noun}</span>}
    </div>
  );
}
