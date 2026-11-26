import "server-only";
import { unstable_cache } from "next/cache";
import { buildPayload } from "./build";
import { BINANCE_INTERVAL, MARKET_NAMES, MARKET_PAIRS } from "./market-pairs";
import type { ChartPayload } from "./payload";
import { isIntraday, type Candles, type Timeframe } from "./types";

// Markets: Bitcoin and gold, live from Binance's free public market data (no key, no account).
// Nothing is stored: candles come from Binance, the indicators are worked out here as for stocks, and
// the server's shared cache keeps each answer for 60 seconds, so Binance is asked at most once a minute
// per coin and timeframe however many members are watching. The live candle itself moves in each
// browser, straight from Binance's stream (components/chart/ChartApp.tsx).

// PAXG: one token per troy ounce of gold; it follows XAU/USD closely (no free live XAU/USD feed exists).
export const MARKETS = {
  BTC: { pair: MARKET_PAIRS.BTC, name: MARKET_NAMES.BTC },
  BTCUSDT: { pair: MARKET_PAIRS.BTCUSDT, name: MARKET_NAMES.BTCUSDT },
  ETHUSDT: { pair: MARKET_PAIRS.ETHUSDT, name: MARKET_NAMES.ETHUSDT },
  EURUSDT: { pair: MARKET_PAIRS.EURUSDT, name: MARKET_NAMES.EURUSDT },
  XAU: { pair: MARKET_PAIRS.XAU, name: MARKET_NAMES.XAU },
} as const;
export type MarketSymbol = keyof typeof MARKETS;
export const isMarket = (s: string): s is MarketSymbol => s in MARKETS;

const BASE = "https://data-api.binance.vision/api/v3/klines";

async function klines(pair: string, interval: string, limit = 1000): Promise<Candles> {
  const res = await fetch(`${BASE}?symbol=${pair}&interval=${interval}&limit=${limit}`, { next: { revalidate: 60 } });
  if (!res.ok) throw new Error(`Binance ${res.status}`);
  const rows = (await res.json()) as [number, string, string, string, string, string][];
  const c: Candles = { time: [], open: [], high: [], low: [], close: [], volume: [] };
  for (const r of rows) {
    c.time.push(r[0]);
    c.open.push(Number(r[1]));
    c.high.push(Number(r[2]));
    c.low.push(Number(r[3]));
    c.close.push(Number(r[4]));
    c.volume.push(Number(r[5]));
  }
  return c;
}

/**
 * The finished chart (candles and indicators) for one coin and timeframe, shared by every member for
 * 60 seconds: the server works it out at most once a minute however many people are watching.
 */
export const loadMarket = unstable_cache(async (symbol: MarketSymbol, tf: Timeframe) => buildMarket(symbol, tf), ["market-chart"], { revalidate: 60 });

async function buildMarket(symbol: MarketSymbol, tf: Timeframe): Promise<ChartPayload | null> {
  const m = MARKETS[symbol];
  try {
    const daily = await klines(m.pair, "1d");
    const candles = isIntraday(tf) ? await klines(m.pair, BINANCE_INTERVAL[tf]) : daily;
    if (!candles.time.length) return null;
    const payload = buildPayload({ exchange: "MKT", symbol, name: m.name, updatedAt: new Date().toISOString(), benchmark: null }, candles, null, tf, daily);
    // Better RSI's table: every timeframe from Binance (stocks have daily only).
    const { betterRsi } = await import("./betterrsi");
    const frames = await Promise.all((["1h", "4h", "12h", "1d", "1w"] as const).map((iv) => klines(m.pair, iv, 200).catch(() => null)));
    payload.brsi.mtf = ["1H", "4H", "12H", "D", "W"].map((label, k) => ({ tf: label, above: frames[k] ? betterRsi(frames[k]).above : null }));
    // Turnover in crore rupees means nothing for a US-dollar market.
    payload.vol.stats = { ...payload.vol.stats, turnoverCr: null, turnoverChange: null };
    return { ...payload, history: "all" };
  } catch (e) {
    // Not cached: thrown errors aren't kept, so the next request tries Binance again.
    console.error("loadMarket:", (e as Error).message);
    throw e;
  }
}
