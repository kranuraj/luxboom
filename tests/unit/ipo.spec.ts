import { expect, test } from "@playwright/test";
import type { CalendarRow } from "../../lib/calendar";
import { crore, healthOf, leastOf, peOf, returnOf, times } from "../../lib/ipo";
import { scoreOf } from "../../lib/ipo-score";

type Row = CalendarRow["ipos"][number];
const row = (q: number | undefined, n: number | undefined, sme = false): Row => ({ s: "A", n: "A", sme, open: "2026-12-17", close: "2026-12-21", price: [404, 425], lists: "2026-12-24", sure: true, bids: { q, n, t: 1 } });
const AFTER = "2026-12-21T20:03:00+05:30";

test("demand score: the past IPOs' steps, with what followed for that pair of scores", () => {
  // December 2026: weak, middling and strong issues.
  expect(scoreOf(row(1.58, 1.46), AFTER)).toEqual({ score: 1, final: true, of: 57, up: 22, move: -2.6, fell: 11 });
  expect(scoreOf(row(14.4, 16.4), AFTER)).toMatchObject({ score: 4 });
  expect(scoreOf(row(143.6, 146.4), AFTER)).toMatchObject({ score: 9, up: 47, of: 47 });
  expect(scoreOf(row(300, 200), AFTER)).toMatchObject({ score: 10 });
  expect(scoreOf(row(300, 200, true), AFTER)).toMatchObject({ score: 10, of: 24 });
});

test("demand score: waits for the last day, says when it can change, and is silent without bids", () => {
  expect(scoreOf(row(5, 5), "2026-12-20T20:03:00+05:30")).toEqual({ waits: true });
  expect(scoreOf(row(5, 5), "2026-12-21T14:33:00+05:30")).toMatchObject({ final: false });
  expect(scoreOf(row(undefined, 5), AFTER)).toBeNull();
  expect(scoreOf({ ...row(1, 1), bids: null }, AFTER)).toBeNull();
});

test("the terms and figures, and nothing where something is missing", () => {
  expect(leastOf({ sme: false, lot: 35, price: [404, 425] })).toEqual({ shares: 35, cost: 14_875 });
  expect(leastOf({ sme: true, lot: 1600, price: [77, 81] })).toEqual({ shares: 3200, cost: 259_200 });
  expect(leastOf({ sme: false, lot: null, price: [81] })).toBeNull();
  const fin = { y: [2024, 2025, 2026], sales: [1, 2, 3], profit: [1, 2, 50], worth: 200, debt: null, eps: 5 };
  expect([peOf({ price: [90, 100], fin }), returnOf({ fin })]).toEqual([20, 25]);
  expect([peOf({ price: [100], fin: { ...fin, eps: -5 } }), peOf({ price: [100], fin: null }), returnOf({ fin: { ...fin, worth: -3 } })]).toEqual([null, null, null]);
  expect([crore(8708.79), crore(38.42), crore(-24.6), times(177.99), times(2.94)]).toEqual(["₹8,709 Cr", "₹38.4 Cr", "−₹24.6 Cr", "178×", "2.9×"]);
});

test("company health: each check scores its part, and a missing figure is left out of the total", () => {
  const fin = { y: [2024, 2025, 2026], sales: [612.4, 745.9, 903.2], profit: [38.1, 52.7, 81.4], worth: 402.6, debt: 118.3, eps: 9.42 };
  const all = healthOf({ price: [200, 220], fin, size: [420, 180], kind: "Packaged Foods" });
  expect(all.checks.map((c) => c.got)).toEqual([2, 2, 2, 0, 1, 1, 1]);
  expect([all.score, all.skipped]).toEqual([9, []]);
  // A lender's borrowings aren't judged; a loss costs the profit checks.
  const weak = healthOf({ price: [100], fin: { ...fin, sales: [100, 95, 90], profit: [5, -2, -8], eps: -1 }, size: [0, 50], kind: "Non Banking Financial Company (NBFC)" });
  expect([weak.score, weak.skipped]).toEqual([0, ["Borrowings"]]);
  expect(healthOf({ price: [100], fin: null, size: [1, 0], kind: null })).toMatchObject({ score: null });
});
