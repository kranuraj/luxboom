import { expect, test } from "@playwright/test";
import { buildPayload } from "../../lib/chart/compose";

test("chart: a stock a few days old still draws (indicators need not have a value yet)", () => {
  for (const n of [1, 2, 10, 34]) {
    const time = Array.from({ length: n }, (_, i) => Date.UTC(2026, 11, 1 + i));
    const close = time.map((_, i) => 100 + i);
    const daily = { time, open: close, high: close.map((v) => v + 2), low: close.map((v) => v - 2), close, volume: close.map(() => 1000) };
    const bench = { time, close: close.map((v) => v * 10) };
    for (const tf of ["D", "W"] as const) {
      const p = buildPayload({ exchange: "NSE", symbol: "NEW", name: null, updatedAt: null, benchmark: "^CRSLDX", rsRating: null, rsRatings: null }, daily, bench, tf);
      expect(p).toBeTruthy();
    }
  }
});
