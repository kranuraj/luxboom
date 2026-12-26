// The position size helper on Today: how many shares to buy so that a fall to the stop costs no more
// than the share of capital the member is ready to lose.
export type SizeInput = { capital: number | null; risk: number | null; buy: number | null; stop: number | null };
export type Size = { shares: number; cost: number; ofCapital: number; loss: number; /** The capital, not the risk, set the number. */ capped: boolean };

/** "5,00,000" → 500000; anything that isn't a number above zero → null. */
export function amount(text: string): number | null {
  const t = text.replace(/[,\s₹%]/g, "");
  const v = /^\d*\.?\d+$|^\d+\.$/.test(t) ? Number(t) : NaN;
  return Number.isFinite(v) && v > 0 ? v : null;
}

/** The size, or what to put right first; null while something is still to be typed. */
export function sizeOf({ capital, risk, buy, stop }: SizeInput): Size | string | null {
  if (risk != null && risk > 100) return "Risk can't be more than 100%.";
  if (buy != null && stop != null && stop >= buy) return "The stop loss has to be below the buy price.";
  if (capital == null || risk == null || buy == null || stop == null) return null;
  const byRisk = Math.floor((capital * risk) / 100 / (buy - stop) + 1e-9);
  const byCapital = Math.floor(capital / buy + 1e-9);
  const shares = Math.min(byRisk, byCapital);
  if (shares < 1) return byCapital < 1 ? "One share costs more than your capital." : "Even one share risks more than that. A closer stop or a little more risk would fit.";
  return { shares, cost: shares * buy, ofCapital: ((shares * buy) / capital) * 100, loss: shares * (buy - stop), capped: byCapital < byRisk };
}
