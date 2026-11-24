import Link from "next/link";
import { notFound } from "next/navigation";
import { ChartApp } from "@/components/chart/ChartApp";
import { demoChart, loadChart, SYMBOL_RE } from "@/lib/chart/build";
import { isDemo } from "@/lib/config";

type Params = { exchange: string; symbol: string };

export async function generateMetadata({ params }: { params: Promise<Params> }) {
  const { symbol } = await params;
  return { title: `${decodeURIComponent(symbol).toUpperCase()} · Chart · LuxBoom` };
}

// The chart page: candles and LuxBoom / LuxRS / LuxVol, computed here on the server.
export default async function ChartPage({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<{ tf?: string }> }) {
  const p = await params;
  const exchange = p.exchange.toUpperCase();
  const symbol = decodeURIComponent(p.symbol).toUpperCase();
  if ((exchange !== "NSE" && exchange !== "BSE") || !SYMBOL_RE.test(symbol)) notFound();
  const tf = (await searchParams).tf?.toUpperCase() === "W" ? "W" : "D";
  const payload = isDemo ? demoChart(exchange, symbol, tf) : await loadChart(exchange, symbol, tf);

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
  return <ChartApp payload={payload} demo={isDemo} />;
}
