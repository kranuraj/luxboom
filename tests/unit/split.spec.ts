import { expect, test } from "@playwright/test";
import { matchBar } from "../../lib/chart/split";

const day = (d: number) => Date.UTC(2026, 10, d);

test("split view: a daily bar finds its week, a week finds its last day", () => {
  const weeks = [day(2), day(9), day(16), day(23)];
  const days = [day(16), day(17), day(18), day(19), day(20), day(23), day(24)];
  // Wednesday 18 Nov (next bar 19 Nov) sits in the week of 16 Nov.
  expect(matchBar(weeks, day(18), day(19))).toBe(2);
  // The latest day sits in the latest week.
  expect(matchBar(weeks, day(24), Number.MAX_SAFE_INTEGER)).toBe(3);
  // The week of 16 Nov (next week 23 Nov) shows on its last day, Friday 20 Nov.
  expect(matchBar(days, day(16), day(23))).toBe(4);
  // A week before the daily candles start: nothing.
  expect(matchBar(days, day(2), day(9))).toBe(-1);
});
