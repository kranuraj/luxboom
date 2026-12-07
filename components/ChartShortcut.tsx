"use client";

import { ChartCandlestick, ExternalLink } from "lucide-react";
import { useRouter } from "next/navigation";
import { chartUrl } from "@/lib/chart/url";

export const LAST_CHART_KEY = "lb_last_chart";

/**
 * Phones: the chart button in the bottom bar. One tap opens the chart last viewed (or the first stock
 * on this tab); the chart's back button returns here.
 */
/** `web`: the "LuxChart" button in the tab row on larger screens. */
/** The chart the member last opened, or the fallback. */
export function lastChartUrl(exchange: string, fallback: string | null): string {
  let target: { exchange: string; symbol: string } | null = null;
  try {
    target = JSON.parse(window.localStorage.getItem(LAST_CHART_KEY) ?? "null");
  } catch {
    target = null;
  }
  if (!target?.symbol) target = { exchange, symbol: fallback ?? "RELIANCE" };
  return chartUrl(target.exchange, target.symbol);
}

export function ChartShortcut({ exchange, fallback, web = false }: { exchange: string; fallback: string | null; web?: boolean }) {
  const router = useRouter();
  const open = () => {
    const url = lastChartUrl(exchange, fallback);
    // Computers: LuxChart opens in its own tab, so the screener stays where it was.
    if (web) window.open(url, "_blank", "noopener");
    else router.push(url);
  };
  if (web)
    return (
      <button type="button" className="chart-link" title="Open LuxChart in a new tab" onClick={open}>
        <ChartCandlestick size={16} strokeWidth={1.75} aria-hidden="true" />
        LuxChart
        <ExternalLink size={13} strokeWidth={2} aria-hidden="true" className="chart-link-out" />
      </button>
    );
  return (
    <button type="button" className="nav-search nav-chart" aria-label="Open chart" title="Chart" onClick={open}>
      <ChartCandlestick size={21} strokeWidth={1.9} aria-hidden="true" />
    </button>
  );
}
