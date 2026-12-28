import { expect, test } from "@playwright/test";
import { cleanAverage, dvrs, lineAverage } from "@/lib/chart/dvrs";
import { alignBenchmark, luxrs } from "@/lib/chart/luxrs";
import { buildPayload } from "@/lib/chart/compose";
import { dayToTime } from "@/lib/chart/types";
import { loadFixtures, toCandles } from "./fixtures";

test("DVRS: stock over index, and a new high before the price when only the index falls", () => {
  const n = 300;
  // The price peaks early and then stands just under it, while the index slides at the end.
  const close = Array.from({ length: n }, (_, i) => (i === 100 ? 110 : 100));
  const bench = Array.from({ length: n }, (_, i) => (i < 290 ? 100 : 100 - (i - 289) * 2));
  const d = dvrs(close, bench);
  expect(d.rs[0]).toBe(1);
  expect(d.newHigh[n - 1]).toBe(true);
  expect(d.beforePrice[n - 1]).toBe(true);
  expect(d.newHigh[280]).toBe(false);
  expect(d.up.lastIndexOf(true)).toBe(290);
});

test("DVRS: on real stocks the marks agree with a direct look-back, and the line ends at the rating", () => {
  let marks = 0;
  for (const f of loadFixtures().filter((x) => x.benchmark)) {
    const c = toCandles(f.candles);
    const b = { time: f.benchmark!.date.map(dayToTime), close: f.benchmark!.close.map((v) => v ?? NaN) };
    const bench = alignBenchmark(c.time, b.time, b.close);
    const d = dvrs(c.close, bench);
    for (let i = 252; i < c.close.length; i++) {
      const rs = c.close.slice(i - 252, i).map((v, k) => v / bench[i - 252 + k]);
      if (rs.some((v) => !Number.isFinite(v))) continue;
      const nh = c.close[i] / bench[i] > Math.max(...rs);
      expect(d.newHigh[i]).toBe(nh);
      expect(d.beforePrice[i]).toBe(nh && c.close[i] <= Math.max(...c.close.slice(i - 252, i)));
      if (nh) marks++;
    }
    const meta = { exchange: "NSE" as const, symbol: f.symbol, name: null, updatedAt: null, benchmark: "^CRSLDX" };
    const p = buildPayload({ ...meta, rsRating: 87 }, c, b, "D");
    expect(p.dvrs!.rs.at(-1)).toBeCloseTo(87, 3);
    expect(p.dvrs!.rating).toBe(87);
    expect(p.dvrs!.ratings).toBeNull();
    expect(buildPayload({ ...meta, rsRating: 87, rsRatings: [1, 2, null, 4, 87] }, c, b, "D").dvrs!.ratings).toEqual([1, 2, null, 4, 87]);
    expect(buildPayload(meta, c, b, "D").dvrs!.rating).toBeNull();
    expect(buildPayload(meta, c, null, "D").dvrs).toBeNull();
  }
  expect(marks).toBeGreaterThan(0);
});

test("DVRS: a member's own average is kept in range and worked out as asked", () => {
  expect(cleanAverage({ type: "x" as never, length: 9999 })).toEqual({ type: "ema", length: 200 });
  expect(cleanAverage(null)).toEqual({ type: "ema", length: 21 });
  expect(lineAverage([1, 2, 3, 6], { type: "sma", length: 2 }).avg.slice(1)).toEqual([1.5, 2.5, 4.5]);
});

test("DVRS: its background follows its own line and average, not LuxRS", () => {
  const up = Array.from({ length: 60 }, (_, i) => 100 + i);
  const s3 = { type: "sma" as const, length: 3 };
  expect(lineAverage(up, s3).bg.slice(0, 8)).toBe("-------g");
  expect(lineAverage(up, s3).bg.at(-1)).toBe("g");
  expect(lineAverage([...up].reverse(), s3).bg.at(-1)).toBe("r");
  // A dip under an average that is still rising is neither.
  expect(lineAverage([...up, 150], s3).bg.at(-1)).toBe("n");
  let same = 0, all = 0, green = 0, red = 0, runs = 0;
  for (const f of loadFixtures().filter((x) => x.benchmark)) {
    const c = toCandles(f.candles);
    const bench = alignBenchmark(c.time, f.benchmark!.date.map(dayToTime), f.benchmark!.close.map((v) => v ?? NaN));
    const bg = dvrs(c.close, bench).bg;
    const trend = luxrs(c, bench).trend;
    for (let i = 60; i < bg.length; i++) {
      all++;
      if (bg[i] === "g") green++;
      if (bg[i] === "r") red++;
      if (bg[i] !== bg[i - 1]) runs++;
      if ((bg[i] === "g") === trend[i] > 20) same++;
    }
  }
  console.log(`green ${((green / all) * 100).toFixed(0)}% red ${((red / all) * 100).toFixed(0)}%, average stretch ${(all / runs).toFixed(1)} bars, green agrees with LuxRS on ${((same / all) * 100).toFixed(0)}% of bars`);
  expect(green).toBeGreaterThan(0);
  expect(same).toBeLessThan(all);
});

test("DVRS: its Trend and Momentum Scores come from its own line and average", () => {
  const wave = (drift: number) => Array.from({ length: 200 }, (_, i) => Math.exp(drift * i + 0.01 * Math.sin(i)));
  const flat = Array.from({ length: 200 }, () => 100);
  const score = (rs: number[]) => dvrs(rs, flat);
  const [up, down] = [score(wave(0.004)), score(wave(-0.004))];
  expect(up.ts!).toBeGreaterThan(30);
  expect(down.ts!).toBeLessThan(-30);
  expect(up.ms!).toBeGreaterThan(10);
  expect(down.ms!).toBeLessThan(-10);
  // The level of the line doesn't matter, and a longer average reads its own trend.
  expect(dvrs(wave(0.004).map((v) => v * 37), flat).ts!).toBeCloseTo(up.ts!, 6);
  const mild = wave(0.0008);
  expect(lineAverage(mild, { type: "sma", length: 50 }).ts!).not.toBeCloseTo(dvrs(mild, flat).ts!, 1);
  // Too young: no score rather than a made-up one.
  expect(dvrs(wave(0.004).slice(0, 15), flat.slice(0, 15))).toMatchObject({ ts: null, ms: null });

  const seen: { ts: number; ms: number; lt: number; lm: number }[] = [];
  for (const f of loadFixtures().filter((x) => x.benchmark)) {
    const c = toCandles(f.candles);
    const bench = alignBenchmark(c.time, f.benchmark!.date.map(dayToTime), f.benchmark!.close.map((v) => v ?? NaN));
    const l = luxrs(c, bench);
    for (let n = 120; n <= c.close.length; n += 9) {
      const d = dvrs(c.close.slice(0, n), bench.slice(0, n));
      seen.push({ ts: d.ts!, ms: d.ms!, lt: l.trend[n - 1], lm: l.momentum[n - 1] });
    }
  }
  expect(seen.every((s) => Math.abs(s.ts) <= 100 && Math.abs(s.ms) <= 100)).toBe(true);
  const at = (k: "ts" | "ms" | "lt" | "lm", q: number) => seen.map((s) => s[k]).sort((a, b) => a - b)[Math.floor(q * (seen.length - 1))].toFixed(0);
  for (const k of ["ts", "lt", "ms", "lm"] as const) console.log(k, [0.05, 0.25, 0.5, 0.75, 0.95].map((q) => at(k, q)).join(" "));
  const side = (v: number) => (v > 10 ? 1 : v < -10 ? -1 : 0);
  console.log("same reading as LuxRS: TS", (seen.filter((s) => side(s.ts) === side(s.lt)).length / seen.length).toFixed(2), "MS", (seen.filter((s) => side(s.ms) === side(s.lm)).length / seen.length).toFixed(2), "n", seen.length);
});

test("each candle carries how far an EMA's cloud reaches: half the average true range", () => {
  const n = 40;
  const flat = (v: number) => Array.from({ length: n }, () => v);
  const candles = { time: Array.from({ length: n }, (_, i) => Date.UTC(2026, 0, 1 + i)), open: flat(100), high: flat(104), low: flat(98), close: flat(100), volume: flat(1000) };
  const p = buildPayload({ exchange: "NSE", symbol: "A", name: "A", updatedAt: null, benchmark: null }, candles, null, "D");
  expect(p.boom.cloud).toHaveLength(n);
  expect(p.boom.cloud!.at(-1)).toBe(3); // every day's range is 6
});
