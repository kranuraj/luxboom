import { expect, test } from "@playwright/test";
import { rsi } from "@/lib/chart/rsi";
import { loadFixtures, toCandles } from "./fixtures";

const series = (close: number[]) => ({ time: close.map((_, i) => i), open: close, high: close, low: close, close, volume: close.map(() => 1) });

test("RSI: only rises → 100, only falls → 0, first value on bar 14", () => {
  const up = rsi(series(Array.from({ length: 40 }, (_, i) => 100 + i)));
  expect(Number.isNaN(up.rsi[13])).toBe(true);
  expect(up.rsi[14]).toBe(100);
  expect(rsi(series(Array.from({ length: 40 }, (_, i) => 100 - i))).rsi[30]).toBe(0);
});

test("RSI: Wilder's textbook example (14 bars) and stays within 0–100 on real stocks", () => {
  // The StockCharts worked example (70.53 with its rounded steps; 70.46 exact).
  const c = [44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.1, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28];
  expect(rsi(series(c)).rsi[14]).toBeCloseTo(70.5, 0);
  for (const f of loadFixtures()) {
    const r = rsi(toCandles(f.candles));
    for (const v of [...r.rsi, ...r.ma]) if (Number.isFinite(v)) expect(v >= 0 && v <= 100).toBe(true);
  }
});
