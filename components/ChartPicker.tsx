"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { chartUrl, tradingViewUrl } from "@/lib/chart/url";

type Pick = { exchange: string; symbol: string; tf: "D" | "W"; x: number; y: number };

const EVENT = "lb:chart-pick";

/**
 * Asks where to open a stock: LuxChart (in-app) or TradingView. Call from a click handler; a plain
 * click is intercepted, while Ctrl / Cmd / middle click keep the link's normal behaviour.
 */
export function pickChart(e: React.MouseEvent, exchange: string, symbol: string, tf: "D" | "W" = "D") {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  e.stopPropagation();
  window.dispatchEvent(new CustomEvent<Pick>(EVENT, { detail: { exchange, symbol, tf, x: e.clientX, y: e.clientY } }));
}

/** Mounted once in the root layout. */
export function ChartPicker() {
  const router = useRouter();
  const [pick, setPick] = useState<Pick | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPick = (e: Event) => setPick((e as CustomEvent<Pick>).detail);
    window.addEventListener(EVENT, onPick);
    return () => window.removeEventListener(EVENT, onPick);
  }, []);

  useEffect(() => {
    if (!pick) return;
    box.current?.querySelector("a")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPick(null);
    const onDown = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setPick(null);
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [pick]);

  if (!pick) return null;
  // Desktop: beside the pointer, kept on screen. Phones: a sheet at the bottom (CSS).
  const left = Math.min(pick.x, window.innerWidth - 236);
  const top = Math.min(pick.y + 8, window.innerHeight - 140);
  const lux = chartUrl(pick.exchange, pick.symbol, pick.tf);
  return (
    <div ref={box} className="chart-pick" role="dialog" aria-label={`Open ${pick.symbol}`} style={{ left, top }}>
      <p className="chart-pick-title">{pick.symbol}</p>
      <a
        href={lux}
        onClick={(e) => {
          e.preventDefault();
          setPick(null);
          router.push(lux);
        }}
      >
        LuxChart
      </a>
      <a href={tradingViewUrl(pick.exchange, pick.symbol)} target="_blank" rel="noopener noreferrer" onClick={() => setPick(null)}>
        TradingView ↗
      </a>
    </div>
  );
}
