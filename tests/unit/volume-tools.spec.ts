import { test, expect } from "@playwright/test";
import { anchoredVwap, volumeProfile } from "../../lib/chart/volume-tools";

const bars = {
  open: [10, 11, 12, 11],
  high: [12, 13, 14, 12],
  low: [9, 10, 11, 10],
  close: [11, 12, 13, 10],
  volume: [100, 200, 300, 400],
};

test("Anchored VWAP: volume-weighted hlc3 from the first bar", () => {
  const r = anchoredVwap(bars);
  const tp = [32 / 3, 35 / 3, 38 / 3, 32 / 3];
  expect(r.vwap[0]).toBeCloseTo(tp[0]);
  expect(r.vwap[1]).toBeCloseTo((tp[0] * 100 + tp[1] * 200) / 300);
  expect(r.sd[0]).toBeCloseTo(0);
  expect(r.sd[3]).toBeGreaterThan(0);
});

test("Volume profile: all volume shared out, POC inside the value area holding 70%", () => {
  const p = volumeProfile(bars, 10)!;
  const total = p.up.reduce((s, v, i) => s + v + p.down[i], 0);
  expect(total).toBeCloseTo(1000);
  expect(p.low).toBe(9);
  expect(p.vaLow).toBeLessThanOrEqual(p.poc);
  expect(p.vaHigh).toBeGreaterThanOrEqual(p.poc);
  let va = 0;
  for (let r = p.vaLow; r <= p.vaHigh; r++) va += p.up[r] + p.down[r];
  expect(va / total).toBeGreaterThanOrEqual(0.7);
  // The last bar closed down: its volume is down volume.
  expect(p.down.reduce((s, v) => s + v, 0)).toBeCloseTo(400);
});
