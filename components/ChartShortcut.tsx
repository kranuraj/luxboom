"use client";

import { ChartCandlestick, ExternalLink } from "lucide-react";
import Link from "next/link";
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
  // Computers: LuxChart opens in its own tab, so the screener stays where it was. A real link, because
  // a pop-up blocker can stop a scripted window.open (the click then did nothing). The last chart is only
  // known in the browser, so the address is set as the press starts, for any kind of click.
  if (web) {
    const aim = (e: React.SyntheticEvent<HTMLAnchorElement>) => {
      e.currentTarget.href = lastChartUrl(exchange, fallback);
    };
    return (
      <Link
        className="chart-link"
        href={chartUrl(exchange, fallback ?? "RELIANCE")}
        target="_blank"
        rel="noopener"
        prefetch={false}
        title="Open LuxChart in a new tab"
        onPointerDown={aim}
        onClick={aim}
      >
        <ChartCandlestick size={16} strokeWidth={1.75} aria-hidden="true" />
        LuxChart
        <ExternalLink size={13} strokeWidth={2} aria-hidden="true" className="chart-link-out" />
      </Link>
    );
  }
  const open = () => router.push(lastChartUrl(exchange, fallback));
  return (
    <button type="button" className="nav-search nav-chart" aria-label="Open chart" title="Chart" onClick={open}>
      <ChartCandlestick size={21} strokeWidth={1.9} aria-hidden="true" />
    </button>
  );
}
