// Price action's order blocks checked against a bar-by-bar copy of the reference script's volumetric
// order-block logic (internal pivots of 5, crossover breaks, the lowest-low / highest-high candle
// strictly between pivot and break, that candle's volume, close-through mitigation, the latest 5 per
// side). The copy takes our two deliberate improvements as options, so the test shows that everything
// else gives exactly the same blocks and numbers, and how often each improvement changes the result.
import { expect, test } from "@playwright/test";
import type { Candles } from "@/lib/chart/types";
import { pac } from "@/lib/chart/pac";
import { loadFixtures, toCandles } from "./fixtures";

type Block = { from: number; top: number; bottom: number; up: boolean; volume: number };

function reference(c: Candles, opts: { trueOverlap: boolean; flatTops: boolean }): Block[] {
  const n = c.close.length;
  const L = 5;
  const isPivot = (i: number, high: boolean) => {
    if (i - L < 0 || i + L >= n) return false;
    for (let k = i - L; k <= i + L; k++) {
      if (k === i) continue;
      const a = high ? c.high[k] : -c.low[k];
      const b = high ? c.high[i] : -c.low[i];
      // The script's test is strict on both sides; ours lets the first of equal bars count.
      if (opts.flatTops ? (k < i ? a >= b : a > b) : a >= b) return false;
    }
    return true;
  };
  const upP: { p: number; at: number }[] = [];
  const dnP: { p: number; at: number }[] = [];
  let highsSeen = 0;
  let lowsSeen = 0;
  let hN = -1;
  let lN = -1;
  const bull: Block[] = [];
  const bear: Block[] = [];
  for (let t = 0; t < n; t++) {
    const pv = t - L;
    if (pv >= 0 && isPivot(pv, true)) {
      upP.unshift({ p: c.high[pv], at: pv });
      highsSeen++;
      hN = pv;
    }
    if (pv >= 0 && isPivot(pv, false)) {
      dnP.unshift({ p: c.low[pv], at: pv });
      lowsSeen++;
      lN = pv;
    }
    const cross = (lvl: number, upward: boolean) => (upward ? c.close[t] > lvl && c.close[t - 1] <= lvl : c.close[t] < lvl && c.close[t - 1] >= lvl);
    const make = (upward: boolean, loc: number, list: Block[]) => {
      let k = -1;
      // Most recent first, the first extreme found wins: on a tie, the later candle.
      for (let j = t - 1; j > loc; j--) if (k < 0 || (upward ? c.low[j] < c.low[k] : c.high[j] > c.high[k])) k = j;
      if (k < 0) return;
      const b: Block = { from: k, top: c.high[k], bottom: c.low[k], up: upward, volume: Number.isFinite(c.volume[k]) ? c.volume[k] : 0 };
      const prev = list[0];
      const overlaps = prev && (opts.trueOverlap ? b.bottom < prev.top && b.top > prev.bottom : upward ? b.bottom < prev.top : b.top > prev.bottom);
      if (!overlaps) list.unshift(b);
    };
    if (t > 0 && upP.length && lowsSeen > 1 && cross(upP[0].p, true)) {
      make(true, hN, bull);
      upP.length = 0;
    }
    if (t > 0 && dnP.length && highsSeen > 1 && cross(dnP[0].p, false)) {
      make(false, lN, bear);
      dnP.length = 0;
    }
    // Mitigation: a close through the far edge.
    for (let i = bull.length - 1; i >= 0; i--) if (c.close[t] < bull[i].bottom) bull.splice(i, 1);
    for (let i = bear.length - 1; i >= 0; i--) if (c.close[t] > bear[i].top) bear.splice(i, 1);
  }
  return [...bull.slice(0, 5), ...bear.slice(0, 5)].sort((a, b) => a.from - b.from);
}

const fixtures = loadFixtures();
const ours = (c: Candles): Block[] =>
  (pac(c)?.internalOb ?? []).map(([from, top, bottom, up, volume]) => ({ from, top, bottom, up, volume }));

test("order blocks: the same blocks and volumes as the reference logic (with our two improvements)", () => {
  let blocks = 0;
  for (const f of fixtures) {
    const c = toCandles(f.candles);
    const ref = reference(c, { trueOverlap: true, flatTops: true });
    expect(ours(c), f.symbol).toEqual(ref);
    blocks += ref.length;
  }
  expect(blocks).toBeGreaterThan(20);
});

test("order blocks: how often each improvement changes the result (report)", () => {
  let overlapDiffers = 0;
  let flatDiffers = 0;
  for (const f of fixtures) {
    const c = toCandles(f.candles);
    const best = JSON.stringify(reference(c, { trueOverlap: true, flatTops: true }));
    if (JSON.stringify(reference(c, { trueOverlap: false, flatTops: true })) !== best) overlapDiffers++;
    if (JSON.stringify(reference(c, { trueOverlap: true, flatTops: false })) !== best) flatDiffers++;
  }
  console.log(`of ${fixtures.length} stocks: overlap rule changes the shown blocks on ${overlapDiffers}, flat-top rule on ${flatDiffers}`);
});
