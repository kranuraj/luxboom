"use client";

import { ChartCandlestick } from "lucide-react";
import { useRouter } from "next/navigation";
import { chartUrl } from "@/lib/chart/url";

export const LAST_CHART_KEY = "lb_last_chart";

/**
 * Phones: the chart button in the bottom bar. One tap opens the chart last viewed (or the first stock
 * on this tab); the chart's back button returns here.
 */
export function ChartShortcut({ exchange, fallback }: { exchange: string; fallback: string | null }) {
  const router = useRouter();
  const open = () => {
    let target: { exchange: string; symbol: string } | null = null;
    try {
      target = JSON.parse(window.localStorage.getItem(LAST_CHART_KEY) ?? "null");
    } catch {
      target = null;
    }
    if (!target?.symbol) target = { exchange, symbol: fallback ?? "RELIANCE" };
    router.push(chartUrl(target.exchange, target.symbol));
  };
  return (
    <button type="button" className="nav-search nav-chart" aria-label="Open chart" title="Chart" onClick={open}>
      <ChartCandlestick size={21} strokeWidth={1.9} aria-hidden="true" />
    </button>
  );
}
