import { expect, test } from "@playwright/test";
import { apart, bigMove, byMove, curve, gridSpots, heatOf } from "../../lib/theme-stage";

test("theme stage: tiles never overlap or leave the width, for any number of themes", () => {
  for (const [w, phone] of [[288, true], [358, true], [700, false], [1216, false]] as const)
    for (const n of [1, 5, 20, 83, 120]) {
      const { spots, height } = gridSpots(n, w, phone);
      expect(spots).toHaveLength(n);
      for (const [i, a] of spots.entries()) {
        expect(a.x + a.w).toBeLessThanOrEqual(w + 0.01);
        expect(a.y + a.h).toBeLessThanOrEqual(height + 0.01);
        expect(a.h).toBeGreaterThanOrEqual(64); // two lines of name and the figure
        for (const b of spots.slice(i + 1)) expect(a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false);
      }
    }
});

test("theme stage: best first, themes without a figure last", () => {
  const t = [{ id: 1, r: null }, { id: 2, r: -3 }, { id: 3, r: 4 }, { id: 4, r: 0 }];
  expect(byMove(t, (x) => x.r).map((x) => x.id)).toEqual([3, 4, 2, 1]);
});

test("theme stage: colour steps follow the size and the sign; one runaway doesn't pale the rest", () => {
  const moves = [...Array.from({ length: 19 }, (_, i) => (i - 9) / 3), 40];
  const big = bigMove(moves);
  expect(big).toBeLessThan(4);
  expect([-3, -1, 0, null, 0.05, 1, 40].map((v) => heatOf(v, big))).toEqual([-3, -1, 0, 0, 0, 1, 3]);
  expect(bigMove([])).toBeGreaterThan(0);
});

test("theme stage: names at the lines' ends keep their distance and stay inside", () => {
  const got = apart([10, 11, 12, 390, 391], 19, 16, 396);
  const down = [...got].sort((a, b) => a - b);
  for (let i = 1; i < down.length; i++) expect(down[i] - down[i - 1]).toBeGreaterThanOrEqual(19 - 1e-9);
  expect(down[0]).toBeGreaterThanOrEqual(16);
  expect(down.at(-1)).toBeLessThanOrEqual(396);
  expect(got[0]).toBeLessThan(got[1]);
});

test("theme stage: a line passes through its points without swinging past them", () => {
  const d = curve([{ x: 0, y: 5 }, { x: 10, y: 5 }, { x: 20, y: 50 }, { x: 30, y: 50 }]);
  const ys = [...d.matchAll(/,(-?[\d.]+)/g)].map((m) => Number(m[1]));
  expect(Math.min(...ys)).toBe(5);
  expect(Math.max(...ys)).toBe(50);
  expect(curve([])).toBe("");
});
