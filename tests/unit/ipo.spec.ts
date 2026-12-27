import { expect, test } from "@playwright/test";
import type { CalendarRow } from "../../lib/calendar";
import { crore, leastOf, peOf, returnOf, times } from "../../lib/ipo";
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
