import { test, expect } from "@playwright/test";
import { squeeze, cleanSqueeze } from "../../lib/chart/squeeze";

// A slow zig-zag that tightens: the bands should squeeze inside the channels near the end.
const n = 120;
const close = Array.from({ length: n }, (_, i) => 100 + Math.sin(i / 3) * (i < 60 ? 8 : 0.5));
const c = { close, high: close.map((v) => v + 1), low: close.map((v) => v - 1) };

test("TTM Squeeze: histogram, colours and dots have one entry per bar", () => {
  const s = squeeze(c);
  expect(s.mom.length).toBe(n);
  expect(s.col.length).toBe(n);
  expect(s.dot.length).toBe(n);
  expect(Number.isFinite(s.mom[18])).toBe(false);
  expect(Number.isFinite(s.mom[40])).toBe(true);
  expect(s.dot.slice(0, 19)).toBe("-".repeat(19));
  expect(s.dot.slice(-10)).toMatch(/^[ork]+$/);
  expect(s.dot.slice(40, 55)).toMatch(/g/);
});

test("TTM Squeeze: inputs are kept in range", () => {
  expect(cleanSqueeze({ length: 0, bb: 99, kc1: -1 })).toMatchObject({ length: 2, bb: 10, kc1: 0.1, kc2: 1.5, kc3: 2 });
});
