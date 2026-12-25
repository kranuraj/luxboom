import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { dvrs } from "@/lib/chart/dvrs";
import { alignBenchmark } from "@/lib/chart/luxrs";
import { dayToTime } from "@/lib/chart/types";
import { loadFixtures, toCandles } from "./fixtures";

// The chart's DVRS and the scanner's (scanner/dvrs.py, checked by scanner/test_dvrs.py) must agree: both are
// held to the same numbers. After a wanted change: GOLDEN=1 npx playwright test -c <unit config> dvrs-golden.
const FILE = path.join(__dirname, "../fixtures/dvrs-golden.json");
const DAYS = 12;

test("DVRS: the chart's readings are the ones the scanner is tested against", () => {
  const now: Record<string, unknown[]> = {};
  for (const f of loadFixtures().filter((x) => x.benchmark)) {
    const c = toCandles(f.candles);
    const bench = alignBenchmark(c.time, f.benchmark!.date.map(dayToTime), f.benchmark!.close.map((v) => v ?? NaN));
    const n = c.close.length;
    now[f.symbol] = Array.from({ length: DAYS }, (_, k) => {
      const end = n - DAYS + 1 + k;
      const d = dvrs(c.close.slice(0, end), bench.slice(0, end));
      const i = end - 1;
      const one = (v: number | null) => (v === null ? null : Math.round(v * 1000) / 1000);
      return [one(d.ts), one(d.ms), d.bg[i], d.up[i], d.newHigh[i], d.beforePrice[i]];
    });
  }
  if (process.env.GOLDEN) writeFileSync(FILE, JSON.stringify(now) + "\n");
  expect(now).toEqual(JSON.parse(readFileSync(FILE, "utf8")));
});
