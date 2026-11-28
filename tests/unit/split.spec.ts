import { expect, test } from "@playwright/test";
import { matchBar } from "../../lib/chart/split";
import { buildPayload, miniFrom } from "@/lib/chart/build";
import { loadFixtures, toCandles } from "./fixtures";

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

test("mini charts: the light LuxBoom path matches the full chart's marks", () => {
  for (const f of loadFixtures().slice(0, 3)) {
    const daily = toCandles(f.candles);
    for (const tf of ["D", "W"] as const) {
      const full = buildPayload({ exchange: "NSE", symbol: "X", name: null, updatedAt: null, benchmark: null }, daily, null, tf);
      const mini = miniFrom("NSE", "X", daily, tf);
      expect(mini.candles.close).toEqual(full.candles.close);
      expect(mini.boom.ema).toEqual(full.boom.ema);
      expect(mini.boom.greenDots).toEqual(full.boom.greenDots);
      expect(mini.boom.redDots).toEqual(full.boom.redDots);
      expect(mini.boom.breakouts).toEqual(full.boom.breakouts);
    }
  }
});
