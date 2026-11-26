/** The in-app chart page for a stock (weekly candles with tf "W"). */
export function chartUrl(exchange: string, symbol: string, tf: string = exchange === "MKT" ? "15" : "D") {
  // Markets start on 15-minute candles; stocks on daily.
  const plain = exchange === "MKT" ? tf === "15" : tf === "D";
  return `/chart/${exchange}/${encodeURIComponent(symbol)}${plain ? "" : `?tf=${tf}`}`;
}

/** The same stock on TradingView (opens in a new tab). */
export function tradingViewUrl(exchange: string, symbol: string) {
  return `https://www.tradingview.com/chart/?symbol=${encodeURIComponent(`${exchange}:${symbol}`)}`;
}
