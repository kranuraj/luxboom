/** One stock: last price, change on the day (%), the day's high and low. */
export type LiveQuote = [last: number, change: number, high: number, low: number];
export type LiveQuotes = { day: string; asOf: string; prices: Record<string, LiveQuote> };

const IST_MS = 5.5 * 3_600_000;

/** Weekdays 9:15 am to 8:15 pm IST: the prices change until 3:35 pm, then the evening scans take over. */
export function isPriceTime(now: Date): boolean {
  const t = new Date(now.getTime() + IST_MS);
  const minutes = t.getUTCHours() * 60 + t.getUTCMinutes();
  return t.getUTCDay() % 6 !== 0 && minutes >= 9 * 60 + 15 && minutes < 20 * 60 + 15;
}

export const laterThan = (live: LiveQuotes, scannedAt: string | null | undefined) => !scannedAt || Date.parse(live.asOf) > Date.parse(scannedAt);

/** A stock's quote, never something inherited by name. */
export const quoteOf = (live: LiveQuotes | null, symbol: string): LiveQuote | null => (live && Object.hasOwn(live.prices, symbol) ? live.prices[symbol] : null);

/** "10:35" (IST) */
export const liveTime = (live: LiveQuotes) => new Date(Date.parse(live.asOf) + IST_MS).toISOString().slice(11, 16);

/** Today's daily candle with the latest price laid over it, or null when there is nothing to change
 *  (the last candle is another day's, or already shows it). */
export function liveCandle(last: { time: number; high: number; low: number; close: number }, live: LiveQuotes, symbol: string) {
  const q = quoteOf(live, symbol);
  if (!q || new Date(last.time).toISOString().slice(0, 10) !== live.day) return null;
  const next = { high: Math.max(last.high, q[2]), low: Math.min(last.low, q[3]), close: q[0] };
  return next.high === last.high && next.low === last.low && next.close === last.close ? null : next;
}
