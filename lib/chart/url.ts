/** The in-app chart page for a stock (weekly candles with tf "W"). */
export function chartUrl(exchange: string, symbol: string, tf: "D" | "W" = "D") {
  return `/chart/${exchange}/${encodeURIComponent(symbol)}${tf === "W" ? "?tf=W" : ""}`;
}
