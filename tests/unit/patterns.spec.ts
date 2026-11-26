import { expect, test } from "@playwright/test";
import { patterns } from "@/lib/chart/patterns";
import { loadFixtures, toCandles } from "./fixtures";

const c = (rows: [number, number, number, number][]) => ({
  time: rows.map((_, i) => i),
  open: rows.map((r) => r[0]),
  high: rows.map((r) => r[1]),
  low: rows.map((r) => r[2]),
  close: rows.map((r) => r[3]),
  volume: rows.map(() => 1),
});

test("candle patterns: engulfing, hammer and inside bar with breakout", () => {
  const p = patterns(
    c([
      [105, 106, 99, 100], // 0 red
      [99, 107, 98, 106], // 1 bullish engulfing
      [106, 106.2, 100, 105.8], // 2 hammer (long lower wick, body at the top)
      [105, 110, 100, 108], // 3 mother
      [107, 109, 102, 104], // 4 inside
      [104, 108, 103, 106], // 5 inside
      [106, 113, 105, 112], // 6 breakout up
    ]),
  );
  expect(p.engulf.map((m) => [m[0], m[1]])).toContainEqual([1, true]);
  expect(p.hammer.map((m) => [m[0], m[1]])).toContainEqual([2, true]);
  expect(p.inside).toContainEqual([3, 5, 6, true, false]);
});

test("candle patterns: found on real stocks, all within range", () => {
  let total = 0;
  for (const f of loadFixtures()) {
    const k = toCandles(f.candles);
    const p = patterns(k);
    for (const [i] of [...p.engulf, ...p.hammer]) expect(i >= 0 && i < k.close.length).toBe(true);
    for (const [m, last, brk] of p.inside) expect(m < last && (brk === -1 || brk > last)).toBe(true);
    total += p.engulf.length + p.hammer.length + p.inside.length;
  }
  expect(total).toBeGreaterThan(50);
});
