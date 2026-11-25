/** The in-app chart page for a stock (weekly candles with tf "W"). */
export function chartUrl(exchange: string, symbol: string, tf: "D" | "W" | "M" = "D") {
  return `/chart/${exchange}/${encodeURIComponent(symbol)}${tf === "D" ? "" : `?tf=${tf}`}`;
}

/** The same stock on TradingView (opens in a new tab). */
export function tradingViewUrl(exchange: string, symbol: string) {
  return `https://www.tradingview.com/chart/?symbol=${encodeURIComponent(`${exchange}:${symbol}`)}`;
}
