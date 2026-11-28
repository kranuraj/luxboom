import Link from "next/link";
import { notFound } from "next/navigation";
import { ChartApp } from "@/components/chart/ChartApp";
import { SplitChart } from "@/components/chart/SplitChart";
import { demoChart, loadChart, loadChartDefaultStyles, loadChartSettings, chartAccess, SYMBOL_RE } from "@/lib/chart/build";
import { isDemo } from "@/lib/config";
import { tradingViewUrl } from "@/lib/chart/url";

type Params = { exchange: string; symbol: string };

export async function generateMetadata({ params }: { params: Promise<Params> }) {
  const { symbol } = await params;
  return { title: `${decodeURIComponent(symbol).toUpperCase()} · Chart · LuxBoom` };
}

// The chart page: candles and LuxBoom / LuxRS / LuxVol, computed here on the server.
export default async function ChartPage({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<{ tf?: string; split?: string }> }) {
  const p = await params;
  const exchange = p.exchange.toUpperCase();
  const symbol = decodeURIComponent(p.symbol).toUpperCase();
  if (exchange === "MKT") return marketPage(symbol, (await searchParams).tf);
  if ((exchange !== "NSE" && exchange !== "BSE") || !SYMBOL_RE.test(symbol)) notFound();
  // Split view (desktop): weekly | daily side by side, each side a chart of its own (with its own checks).
  if ((await searchParams).split === "1") return <SplitChart exchange={exchange} symbol={symbol} />;
  const tfParam = (await searchParams).tf?.toUpperCase();
  const tf = tfParam === "W" ? "W" : tfParam === "M" ? "M" : "D";
  // The access check and the member's settings at the same time (both are needed for a member's chart).
  const [access, savedSettings, defaultStyles] = isDemo
    ? (["ok", null, null] as const)
    : await Promise.all([chartAccess(), loadChartSettings().catch(() => null), loadChartDefaultStyles().catch(() => null)]);
  if (access !== "ok") {
    return (
      <div className="chart-empty">
        <h1>{symbol}</h1>
        <p>{access === "off" ? "LuxChart is switched off for now." : "You've opened a lot of charts in the last hour. Please try again in a while."}</p>
        {access === "off" ? (
          <a className="button primary" href={tradingViewUrl(exchange, symbol)} rel="noopener noreferrer">
            Open in TradingView
          </a>
        ) : (
          <Link className="button primary" href="/">
            Back to the screener
          </Link>
        )}
      </div>
    );
  }
  // The member's settings first: they say which index LuxRS compares against.
  let compareWith: string | undefined;
  try {
    compareWith = (JSON.parse(savedSettings?.lb_chart_prefs ?? "null") as { rsBench?: string } | null)?.rsBench;
  } catch {
    // unreadable: the default
  }
  const payload = isDemo ? demoChart(exchange, symbol, tf) : await loadChart(exchange, symbol, tf, false, compareWith);

  if (!payload) {
    return (
      <div className="chart-empty">
        <h1>{symbol}</h1>
        <p>No chart for this stock yet. Charts fill in with the next scan.</p>
        <Link className="button primary" href="/">
          Back to the screener
        </Link>
      </div>
    );
  }
  // One chart for every stock: switching swaps the candles in place (no rebuild), as TradingView does.
  return <ChartApp defaultStyles={defaultStyles} payload={payload} demo={isDemo} savedSettings={savedSettings} />;
}

/** Markets (Bitcoin, gold): live from Binance, nothing stored; 15-minute candles to start with. */
async function marketPage(symbol: string, tfParam?: string) {
  const { isMarket, loadMarket } = await import("@/lib/chart/markets");
  const { isIntraday } = await import("@/lib/chart/types");
  if (!isMarket(symbol)) notFound();
  const t = tfParam?.toUpperCase() ?? "";
  const tf = isIntraday(t) || t === "D" || t === "W" || t === "M" ? t : "15";
  const [payload, savedSettings, defaultStyles] = await Promise.all([
    loadMarket(symbol, tf).catch(() => null),
    isDemo ? null : loadChartSettings().catch(() => null),
    isDemo ? null : loadChartDefaultStyles().catch(() => null),
  ]);
  if (!payload) {
    return (
      <div className="chart-empty">
        <h1>{symbol}</h1>
        <p>Couldn&apos;t reach the price feed just now. Please try again in a minute.</p>
        <Link className="button primary" href="/">
          Back to the screener
        </Link>
      </div>
    );
  }
  return <ChartApp payload={payload} demo={isDemo} savedSettings={savedSettings} defaultStyles={defaultStyles} />;
}
