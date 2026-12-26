import { test, expect } from "@playwright/test";
import { cleanTight, tight, TIGHT_DEFAULTS } from "../../lib/chart/tight";
import { cleanTightIn, TIGHT_IN, TIGHT_SUMS } from "../../lib/chart/tight-prefs";
import { loadFixtures, toCandles } from "./fixtures";

// Forty wide days, five quiet ones under 101, then whatever the test adds.
type Bar = [high: number, low: number, close: number];
const wide = Array.from({ length: 40 }, (_, i): Bar => [104 + (i % 4), 96 - (i % 3), 100]);
const quiet: Bar[] = [[100.8, 99.6, 100.2], [101, 99.8, 100.4], [100.7, 99.9, 100.3], [100.6, 100, 100.3], [100.6, 100, 100.4]];
const candles = (bars: Bar[]) => ({ high: bars.map((b) => b[0]), low: bars.map((b) => b[1]), close: bars.map((b) => b[2]) });

test("Tight pivots: a line at the top of the quiet days, still running", () => {
  const t = tight(candles([...wide, ...quiet]));
  expect(t.r.length).toBe(45);
  expect(t.r.slice(0, 16).every((v) => v === null)).toBe(true);
  expect(t.r[44]).toBe(0);
  const [from, end, price] = t.lines.at(-1)!;
  expect(price).toBe(101);
  expect(from).toBe(41); // the day of that high
  expect(end).toBe(-1);
});

test("Tight pivots: a line ends only when the price has clearly left it", () => {
  const pct = { ...TIGHT_DEFAULTS, end: "pct" as const, pct: 2 };
  const last = (bar: Bar) => tight(candles([...wide, ...quiet, bar]), pct).lines.find((l) => l[2] === 101)!;
  expect(last([102.5, 100, 102])[1]).toBe(-1); // a close above, but not by 2%
  expect(last([104, 100, 103.5])[1]).toBe(45);
  expect(last([100, 95, 95.5])[1]).toBe(45);
});

test("Tight pivots: later days never change what was tight, on real stocks", () => {
  for (const f of loadFixtures()) {
    const c = toCandles(f.candles);
    const all = tight(c);
    const n = c.close.length - 30;
    const then = tight({ high: c.high.slice(0, n), low: c.low.slice(0, n), close: c.close.slice(0, n) });
    expect(all.r.slice(0, n)).toEqual(then.r);
    expect(all.lines.length).toBeGreaterThan(0);
    for (const v of all.r) if (v !== null) expect(v >= 0 && v <= 100).toBe(true);
    for (const [from, end, price] of all.lines) {
      expect(end === -1 || end > from).toBe(true);
      expect(c.high.some((v, i) => i >= from && Math.abs(v / price - 1) < 1e-6)).toBe(true); // a real day's high
    }
    // Joining lines leaves fewer of them.
    expect(tight(c, { ...TIGHT_DEFAULTS, merge: 5 }).lines.length).toBeLessThanOrEqual(all.lines.length);
  }
});

test("Tight pivots: too little history, or a price that never moves, gives nothing", () => {
  expect(tight({ high: [], low: [], close: [] })).toEqual({ r: [], lines: [] });
  expect(tight(candles(Array.from({ length: 40 }, (): Bar => [10, 10, 10]))).lines).toEqual([]);
});

test("Tight pivots: inputs are kept in range, and the browser's defaults are the server's", () => {
  expect(cleanTight({ level: 900, look: 1, adr: -1, merge: NaN, end: "x" as "adr" })).toEqual({ ...TIGHT_DEFAULTS, level: 50, look: 5, adr: 0.1 });
  expect(Object.fromEntries(TIGHT_SUMS.map((k) => [k, TIGHT_IN[k]]))).toEqual(TIGHT_DEFAULTS);
  expect(cleanTightIn({ show: 4, dash: "wavy", level: 20, price: "yes" })).toEqual({ ...TIGHT_IN, level: 20 });
  expect(cleanTightIn(null)).toBeUndefined();
});
