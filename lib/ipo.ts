import type { Ipo } from "@/lib/calendar";

/** lib/ipo-score.ts: how strongly large money bid, 1 to 10, and what followed for IPOs like it. */
export type IpoScore = { waits: true } | { waits?: undefined; score: number; final: boolean; of: number; up: number; move: number; fell: number };

/** The least a small investor can apply for, at the top price: one lot; two on SME issues (SEBI, July 2025). */
export function leastOf(i: Pick<Ipo, "sme" | "lot" | "price">): { shares: number; cost: number } | null {
  const top = i.price.at(-1);
  if (!i.lot || !top) return null;
  const shares = i.lot * (i.sme ? 2 : 1);
  return { shares, cost: shares * top };
}

/** The top price against the last full year's earnings per share; null without a profit. */
export function peOf(i: Pick<Ipo, "price" | "fin">): number | null {
  const top = i.price.at(-1);
  const eps = i.fin?.eps;
  return top && eps && eps > 0 ? top / eps : null;
}

/** The last year's profit as a share of the shareholders' own money, in %. */
export function returnOf(i: Pick<Ipo, "fin">): number | null {
  const f = i.fin;
  return f?.worth && f.worth > 0 ? (100 * f.profit[2]) / f.worth : null;
}

const F = (digits: number) => new Intl.NumberFormat("en-IN", { maximumFractionDigits: digits });
const WHOLE = F(0);
const TENTH = F(1);
/** 8708.79 → "₹8,709 Cr"; 38.42 → "₹38.4 Cr"; −24.6 → "−₹24.6 Cr". */
export const crore = (v: number) => `${v < 0 ? "−" : ""}₹${(Math.abs(v) < 100 ? TENTH : WHOLE).format(Math.abs(v))} Cr`;
export const rupees = (v: number) => `₹${WHOLE.format(v)}`;
/** 178 → "178×"; 2.94 → "2.9×". */
export const times = (v: number) => `${(v < 100 ? TENTH : WHOLE).format(v)}×`;

/** NSE's copy of the prospectus (a zip with the PDF in it). */
export const prospectusUrl = (symbol: string) => `https://nsearchives.nseindia.com/content/ipo/RHP_${encodeURIComponent(symbol)}.zip`;
