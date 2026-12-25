import { chartUrl } from "@/lib/chart/url";

export const LAST_CHART_KEY = "lb_last_chart";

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
