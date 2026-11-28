import LOGOS from "@/lib/logos.json";

// Stocks with a logo file (public/logos/NSE/<SYMBOL>.webp, 48x48, about 0.5 KB each, served with the
// site, nothing in the database). Every other stock keeps its letter mark.
const HAS_LOGO = new Set<string>(LOGOS as string[]);
/** Logo files use "_" where a ticker has "-" (BAJAJ-AUTO → BAJAJ_AUTO.webp). */
const fileOf = (symbol: string) => symbol.replace(/-/g, "_");
export const hasLogo = (symbol: string) => HAS_LOGO.has(fileOf(symbol));

/** A stock's round mark beside its name (chart, watch list, side lists): its logo when we have one,
 *  otherwise its first letter on a soft circle, as TradingView shows stocks without a logo. */
export function StockLogo({ symbol, size = 22 }: { symbol: string; size?: number }) {
  const ch = symbol.replace(/^[^A-Z0-9]+/i, "").charAt(0).toUpperCase() || "?";
  if (hasLogo(symbol)) {
    return (
      <span className="stock-logo has-img" style={{ width: size, height: size }} aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element -- tiny static file, no resizing needed */}
        <img src={`/logos/NSE/${encodeURIComponent(fileOf(symbol))}.webp`} alt="" width={size} height={size} loading="lazy" decoding="async" />
      </span>
    );
  }
  return (
    <span className="stock-logo" style={{ width: size, height: size, fontSize: Math.round(size * 0.48) }} aria-hidden="true">
      {ch}
    </span>
  );
}
