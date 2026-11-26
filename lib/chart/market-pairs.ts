// Markets (Bitcoin, gold): the Binance pair behind each symbol and the stream interval per timeframe.
// Shared by the server (candles and indicators) and the browser (the live candle). Public data, no key.
// BTC/USD uses USDC (a regulated US-dollar coin), the nearest to a plain dollar price on Binance.
export const MARKET_PAIRS: Record<string, string> = { BTC: "BTCUSDC", BTCUSDT: "BTCUSDT", ETHUSDT: "ETHUSDT", XAU: "PAXGUSDT", EURUSDT: "EURUSDT" };
export const MARKET_NAMES: Record<string, string> = { BTC: "Bitcoin · BTC/USD", BTCUSDT: "Bitcoin · BTC/USDT", ETHUSDT: "Ethereum · ETH/USDT", XAU: "Gold · XAU/USD (via PAXG)", EURUSDT: "Euro · EUR/USDT" };
/** Binance interval per timeframe; weekly and monthly have no live stream (they refresh each minute). */
export const BINANCE_INTERVAL: Record<string, string> = { "1": "1m", "3": "3m", "5": "5m", "15": "15m", "60": "1h", "240": "4h", D: "1d" };
export const MARKET_STREAM = "wss://data-stream.binance.vision/ws";
