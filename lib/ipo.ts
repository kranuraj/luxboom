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

export type Check = { name: string; says: string; got: number; of: number };
export type Health = { score: number | null; checks: Check[]; skipped: string[] };

const LENDS = /bank|financ|nbfc|lending/i;
const LEAST_CHECKED = 6;
const pct = (v: number) => `${TENTH.format(v).replace("-", "−")}%`;

/** How the company looks from its own figures, out of 10. It describes; it does not predict: on past
 * main-board IPOs none of these figures told which rose (tested December 2026). A check with no figure
 * is left out of the total, not counted against the company. */
export function healthOf(i: Pick<Ipo, "price" | "fin" | "size" | "kind">): Health {
  const checks: Check[] = [];
  const skipped: string[] = [];
  const add = (name: string, of: number, found: [number, string] | null) => (found ? checks.push({ name, got: found[0], says: found[1], of }) : skipped.push(name));
  const f = i.fin;
  const [first, , last] = f?.sales ?? [];
  const grew = first > 0 && last > 0 ? 100 * (Math.sqrt(last / first) - 1) : null;
  add("Sales growth", 2, grew === null ? null : [grew >= 15 ? 2 : grew >= 5 ? 1 : 0, `${pct(grew)} a year over the last two years`]);
  const p = f?.profit;
  add("Profit record", 2, !p ? null : p.every((v) => v > 0) ? (p[2] > p[0] ? [2, "A profit in all three years, and higher than before"] : [1, "A profit in all three years, but not higher than before"]) : [0, "A loss in at least one of the three years"]);
  const back = returnOf(i);
  add("Return on owners' money", 2, back === null ? null : [back >= 15 ? 2 : back >= 10 ? 1 : 0, `${pct(back)} last year (15% or more is strong)`]);
  const margin = p && last > 0 ? (100 * p[2]) / last : null;
  add("Profit margin", 1, margin === null ? null : [margin >= 10 ? 1 : 0, `₹${TENTH.format(margin).replace("-", "−")} of profit on every ₹100 of sales`]);
  // Borrowing is a lender's raw material, so it says nothing about one.
  const owed = f && f.debt !== null && f.worth !== null && f.worth > 0 && !LENDS.test(i.kind ?? "") ? f.debt / f.worth : null;
  add("Borrowings", 1, owed === null ? null : [owed <= 0.5 ? 1 : 0, `₹${TENTH.format(100 * owed)} borrowed for every ₹100 of its own (up to ₹50 is low)`]);
  const pe = peOf(i);
  const loss = f?.eps != null && f.eps <= 0;
  add("Price against earnings", 1, pe ? [pe <= 25 ? 1 : 0, `${TENTH.format(pe)}× earnings at the top price (up to 25× passes)`] : loss ? [0, "No earnings to compare the price with"] : null);
  const whole = i.size ? i.size[0] + i.size[1] : 0;
  add("Where the money goes", 1, whole > 0 ? [i.size![0] >= whole / 2 ? 1 : 0, !i.size![1] ? "All of it is new money for the company" : !i.size![0] ? "None of it reaches the company: holders are selling" : `${Math.round((100 * i.size![0]) / whole)}% goes to the company, the rest to holders selling`] : null);
  const of = checks.reduce((n, c) => n + c.of, 0);
  const got = checks.reduce((n, c) => n + c.got, 0);
  return { score: of >= LEAST_CHECKED ? Math.round((10 * got) / of) : null, checks, skipped };
}
