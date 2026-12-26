import Link from "next/link";
import { notFound } from "next/navigation";
import { ChartApp } from "@/components/chart/ChartApp";
import { demoChart, loadChart, loadChartDefaultStyles, loadChartSettings, chartAccess, startsCalmer, SYMBOL_RE } from "@/lib/chart/build";
import { TryAgain } from "@/components/TryAgain";
import { isDemo } from "@/lib/config";
import { tradingViewUrl } from "@/lib/chart/url";

type Params = { exchange: string; symbol: string };

export async function generateMetadata({ params }: { params: Promise<Params> }) {
  const { symbol } = await params;
  return { title: `${decodeURIComponent(symbol).toUpperCase()} · Chart · LuxBoom` };
}

// The chart page: candles and LuxBoom / LuxRS / LuxVol, computed here on the server.
export default async function ChartPage({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<{ tf?: string; pane?: string }> }) {
  const p = await params;
  const exchange = p.exchange.toUpperCase();
  const symbol = decodeURIComponent(p.symbol).toUpperCase();
  if (exchange === "MKT") {
    const sp = await searchParams;
    return marketPage(symbol, sp.tf, sp.pane);
  }
  if ((exchange !== "NSE" && exchange !== "BSE") || !SYMBOL_RE.test(symbol)) notFound();
  const sp = await searchParams;
  const tfParam = sp.tf?.toUpperCase();
  // Inside a split view the links below must leave the frame, not open the screener in half the page.
  const top = sp.pane ? "_top" : undefined;
  const tf = tfParam === "W" ? "W" : tfParam === "M" ? "M" : "D";
  // The access check and the member's settings at the same time (both are needed for a member's chart).
  const [access, savedSettings, defaultStyles] = isDemo
    ? (["ok", null, null] as const)
    : await Promise.all([chartAccess(`${exchange}:${symbol}:${tf}`), loadChartSettings().catch(() => null), loadChartDefaultStyles().catch(() => null)]);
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
          <Link className="button primary" href="/" target={top}>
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
  const [payload, newMember] = isDemo
    ? ([demoChart(exchange, symbol, tf), true] as const)
    : await Promise.all([loadChart(exchange, symbol, tf, false, compareWith), startsCalmer(savedSettings)]);

  if (!payload) {
    return (
      <div className="chart-empty">
        <h1>{symbol}</h1>
        <p>No chart for this stock yet. Charts fill in with the next scan.</p>
        <Link className="button primary" href="/" target={top}>
          Back to the screener
        </Link>
      </div>
    );
  }
  // One chart for every stock: switching swaps the candles in place (no rebuild), as TradingView does.
  return <ChartApp defaultStyles={defaultStyles} payload={payload} demo={isDemo} savedSettings={savedSettings} newMember={newMember} pane={sp.pane} />;
}

/** Markets (Bitcoin, gold): live from Binance, nothing stored; 15-minute candles to start with. */
async function marketPage(symbol: string, tfParam?: string, pane?: string) {
  const top = pane ? "_top" : undefined;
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
        <TryAgain />
        <Link className="button" href="/" target={top}>
          Back to the screener
        </Link>
      </div>
    );
  }
  return <ChartApp payload={payload} demo={isDemo} savedSettings={savedSettings} newMember={isDemo || (await startsCalmer(savedSettings))} defaultStyles={defaultStyles} pane={pane} />;
}
