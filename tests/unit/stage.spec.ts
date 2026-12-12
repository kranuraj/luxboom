import { expect, test } from "@playwright/test";
import { stageAnalysis, stageWeekly } from "@/lib/chart/stage";
import { loadFixtures, toCandles } from "./fixtures";

/** Weekly candles from a list of closes (a small range around each close, steady volume). */
function weeks(closes: number[], vol: (i: number) => number = () => 1000) {
  const t0 = Date.UTC(2015, 0, 2); // a Friday
  return {
    time: closes.map((_, i) => t0 + i * 7 * 86_400_000),
    open: closes.map((c, i) => (i ? closes[i - 1] : c)),
    high: closes.map((c, i) => Math.max(c, i ? closes[i - 1] : c) * 1.01),
    low: closes.map((c, i) => Math.min(c, i ? closes[i - 1] : c) * 0.99),
    close: closes,
    volume: closes.map((_, i) => vol(i)),
  };
}

test("Stage analysis: a full cycle runs 2 → 3 → 4 → 1 → 2, in Weinstein's order", () => {
  const c: number[] = [];
  for (let i = 0; i < 60; i++) c.push(100 + i * 2); // advance
  for (let i = 0; i < 30; i++) c.push(218 + (i % 2 ? 3 : -3)); // top: sideways
  for (let i = 0; i < 50; i++) c.push(215 - i * 2.5); // decline
  for (let i = 0; i < 40; i++) c.push(92 + (i % 2 ? 2 : -2)); // base: sideways
  const breakout = c.length;
  for (let i = 0; i < 30; i++) c.push(110 + i * 2); // breakout and advance
  const r = stageWeekly(weeks(c, (i) => (i === breakout ? 5000 : 1000)));
  // The order of stages (repeats folded).
  const order = r.stage.filter((s, i) => s !== 0 && s !== r.stage[i - 1]);
  expect(order).toEqual([2, 3, 4, 1, 2]);
  expect(r.stage[breakout + 2]).toBe(2);
  // The breakout out of the base came on volume (5× the average).
  expect(r.volBreak.some(Boolean)).toBe(true);
  // A stage never lasts less than the minimum (6 weeks), except the one still running.
  let run = 0;
  for (let i = 1; i < r.stage.length; i++) {
    if (r.stage[i] !== r.stage[i - 1] && r.stage[i - 1] !== 0) expect(run).toBeGreaterThanOrEqual(6);
    run = r.stage[i] === r.stage[i - 1] ? run + 1 : 1;
  }
});

test("Stage analysis on real stocks: one stage per bar, boxes only in Stages 1 and 3", () => {
  for (const f of loadFixtures()) {
    const d = toCandles(f.candles);
    const s = stageAnalysis(d, d, "D", null);
    if (!s) continue;
    expect(s.code.length).toBe(d.close.length);
    expect(s.code).toMatch(/^[0-4]+$/);
    for (let i = 0; i < s.code.length; i++) {
      if (s.hi[i] != null) expect(["1", "3"]).toContain(s.code[i]);
      if (s.hi[i] != null && s.lo[i] != null) expect(s.hi[i]!).toBeGreaterThanOrEqual(s.lo[i]!);
    }
  }
});

test("Stage analysis: a breakout on light volume waits for price to hold above the base; on volume it counts at once", () => {
  const c: number[] = [];
  for (let i = 0; i < 50; i++) c.push(200 - i * 2); // decline
  for (let i = 0; i < 40; i++) c.push(102 + (i % 2 ? 2 : -2)); // base
  const breakout = c.length;
  for (let i = 0; i < 20; i++) c.push(115 + i * 1.5); // out of the base
  const quiet = stageWeekly(weeks(c));
  const loud = stageWeekly(weeks(c, (i) => (i === breakout ? 5000 : 1000)));
  expect(loud.stage[breakout]).toBe(2);
  expect(quiet.stage[breakout]).toBe(1);
  // Light volume: Stage 2 only once price has held above the box for a few weeks.
  const first = quiet.stage.findIndex((s, i) => i >= breakout && s === 2);
  expect(first).toBeGreaterThan(breakout + 2);
});

test("Stage analysis: Mansfield RS is below zero for a stock lagging its index", () => {
  const c = Array.from({ length: 120 }, (_, i) => 100 + i); // rising slowly
  const index = Array.from({ length: 120 }, (_, i) => 100 * 1.02 ** i); // rising much faster
  const r = stageWeekly(weeks(c), index);
  expect(r.rs[119]).toBeLessThan(0);
  expect(stageWeekly(weeks(c)).rs.every((v) => Number.isNaN(v))).toBe(true);
});

test("Stage analysis: a steep advance is marked late; a pullback to the average and a new high on volume is a continuation", () => {
  const c: number[] = [];
  for (let i = 0; i < 40; i++) c.push(100 + i); // steady advance (Stage 2)
  for (let i = 0; i < 8; i++) c.push(139 - i * 1.5); // pullback towards the rising average
  const pop = c.length;
  for (let i = 0; i < 6; i++) c.push(145 + i * 3); // new highs (on volume at `pop`)
  for (let i = 0; i < 30; i++) c.push(160 * 1.04 ** i); // runaway: far above the average
  const r = stageWeekly(weeks(c, (i) => (i === pop ? 3000 : 1000)));
  expect(r.stage[pop]).toBe(2);
  expect(r.cont[pop]).toBe(true);
  expect(r.late[c.length - 1]).toBe(true);
  expect(r.late.slice(0, 40).some(Boolean)).toBe(false);
});
