import { test, expect } from "@playwright/test";
import { patterns } from "../../lib/chart/patterns";
import { loadFixtures, toCandles } from "./fixtures";

// A clean W: down into a low, up to a neckline, back to the same low, then a close above the neckline.
function w(): Parameters<typeof patterns>[0] {
  const path = [
    ...Array.from({ length: 20 }, (_, i) => 130 - i * 1.5), // falling into the first low (100.5 → ~101)
    ...Array.from({ length: 8 }, (_, i) => 101 + i * 2), // up to the neckline
    ...Array.from({ length: 8 }, (_, i) => 115 - i * 2), // back down
    ...Array.from({ length: 12 }, (_, i) => 101 + i * 2.2), // up through the neckline
  ];
  const close = path;
  return {
    time: close.map((_, i) => 1_700_000_000_000 + i * 86_400_000),
    open: close.map((c, i) => (i ? close[i - 1] : c)),
    high: close.map((c) => c + 1),
    low: close.map((c) => c - 1),
    close,
    volume: close.map(() => 1000),
  } as never;
}

test("double bottom: two equal lows, a neckline between, confirmed by the close above it", () => {
  const db = patterns(w()).double;
  expect(db.length).toBe(1);
  const [i1, i2, nb, neck, brk] = db[0];
  expect(i2 - i1).toBeGreaterThanOrEqual(10);
  expect(nb).toBeGreaterThan(i1);
  expect(nb).toBeLessThan(i2);
  expect(brk).toBeGreaterThan(i2);
  expect(w().close[brk]).toBeGreaterThan(neck);
});

test("double bottom: found on real charts, never before its second low", () => {
  let count = 0;
  for (const f of loadFixtures()) {
    const c = toCandles(f.candles);
    for (const [i1, i2, nb, neck, brk] of patterns(c).double) {
      count++;
      expect(i1 < nb && nb < i2).toBe(true);
      if (brk >= 0) expect(c.close[brk]).toBeGreaterThan(neck);
    }
  }
  console.log("double bottoms in fixtures:", count, loadFixtures().map((f) => `${f.symbol}:${patterns(toCandles(f.candles)).double.length}`).join(" "));
  expect(count).toBeGreaterThan(0);
});

test("double top: the same W upside down is found as an M, confirmed by the close below the neckline", () => {
  const c = w() as unknown as { open: number[]; high: number[]; low: number[]; close: number[] };
  const m = { ...c, open: c.open.map((v) => 300 - v), high: c.low.map((v) => 300 - v), low: c.high.map((v) => 300 - v), close: c.close.map((v) => 300 - v) };
  const p = patterns(m as never);
  expect(p.doubleTop.length).toBe(1);
  const [, , , neck, brk] = p.doubleTop[0];
  expect(m.close[brk]).toBeLessThan(neck);
  expect(p.double.length).toBe(0);
});
