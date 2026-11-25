/** A stock's round mark beside its name (chart, watch list, side lists): its first letter on a soft
 *  circle, as TradingView shows stocks without a logo. */
export function StockLogo({ symbol, size = 22 }: { symbol: string; size?: number }) {
  const ch = symbol.replace(/^[^A-Z0-9]+/i, "").charAt(0).toUpperCase() || "?";
  return (
    <span className="stock-logo" style={{ width: size, height: size, fontSize: Math.round(size * 0.48) }} aria-hidden="true">
      {ch}
    </span>
  );
}
