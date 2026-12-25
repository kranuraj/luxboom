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
