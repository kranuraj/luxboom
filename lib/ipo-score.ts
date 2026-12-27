import "server-only";
import type { CalendarRow } from "@/lib/calendar";
import type { IpoScore } from "@/lib/ipo";
import { todayIST } from "@/lib/dates";

// How strongly large money bid for an IPO, 1 to 10, against past IPOs. It speaks of the first day only.
// Tested in December 2026 on NSE's IPOs since 2021: the ten steps are the tenths of the 2021–24 IPOs, and
// what followed is counted on the 2025–26 ones, which had no part in the steps (437 main-board, 390 SME;
// rank correlation with the first day's move 0.67 and 0.59). Nothing tested, these bids included, said how
// a stock did in the months after. The collecting script is in git's history: scanner/ipo_study.py.
const CUTS = {
  main: [1.99, 2.87, 4.78, 6.05, 7.39, 8.3, 9.18, 9.66, 10.31],
  sme: [1.08, 2.08, 3.25, 4.26, 5.43, 6.2, 6.8, 7.42, 8.28],
};
/** For scores 1–2, 3–4 … 9–10: IPOs, how many closed the first day higher, the middle move in %, how many fell over 10%. */
const AFTER = {
  main: [[57, 22, -2.6, 11], [40, 25, 2.1, 4], [28, 23, 6.2, 1], [46, 40, 18.3, 0], [47, 47, 28.6, 0]],
  sme: [[96, 47, -0.1, 20], [24, 17, 9.3, 6], [12, 9, 5.3, 0], [14, 14, 25.3, 0], [24, 24, 81, 0]],
};

export function scoreOf(ipo: CalendarRow["ipos"][number], asOf: string): IpoScore | null {
  const read = new Date(asOf);
  const day = todayIST(read);
  // Large investors bid on the last day: before it, the figure would only mislead.
  if (day < ipo.close) return { waits: true };
  if (ipo.bids?.q == null || ipo.bids.n == null) return null;
  const strength = Math.log1p(ipo.bids.q) + Math.log1p(ipo.bids.n);
  const board = ipo.sme ? "sme" : "main";
  const score = 1 + CUTS[board].filter((c) => strength >= c).length;
  const [of, up, move, fell] = AFTER[board][Math.floor((score - 1) / 2)];
  // Bidding ends at 5 pm; NSE's figures settle over the evening.
  const final = day > ipo.close || read.getTime() >= Date.parse(`${ipo.close}T19:00:00+05:30`);
  return { score, final, of, up, move, fell };
}
