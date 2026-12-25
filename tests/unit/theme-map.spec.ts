import { expect, test } from "@playwright/test";
import { labelled, scaleOf, smoothed } from "../../lib/theme-map";

test("rotation map: one runaway theme doesn't squash the rest, and quiet days keep a sensible scale", () => {
  const usual = Array.from({ length: 99 }, (_, i) => ({ x: (i % 10) - 5, y: (i % 20) - 10 }));
  expect(scaleOf([...usual, { x: 400, y: 5 }]).x).toBeLessThan(10);
  expect(scaleOf([{ x: 0.1, y: 1 }])).toEqual({ x: 5, y: 10 });
  expect(scaleOf([])).toEqual({ x: 5, y: 10 });
});

test("rotation map: a path keeps its exact ends", () => {
  expect(smoothed([{ x: 0, y: 0 }, { x: 3, y: 9 }, { x: 6, y: 0 }])).toEqual([{ x: 0, y: 0 }, { x: 3, y: 3 }, { x: 6, y: 0 }]);
});

test("rotation map: names never overlap or leave the map; the first asked for wins", () => {
  const dots = Array.from({ length: 80 }, (_, i) => ({ id: i, text: `Theme number ${i}`, x: 20 + ((i * 53) % 560), y: 20 + ((i * 31) % 360) }));
  const got = labelled([{ id: 99, text: "First", x: 300, y: 200 }, ...dots.filter((d) => Math.hypot(d.x - 300, d.y - 200) > 60)], 600, 400);
  expect(got[0].id).toBe(99);
  expect(got.length).toBeGreaterThan(5);
  const boxes = got.map((l) => ({ l: l.end ? l.x - l.text.length * 6.3 : l.x, r: l.end ? l.x : l.x + l.text.length * 6.3, y: l.y }));
  for (const [i, a] of boxes.entries()) {
    expect(a.l).toBeGreaterThanOrEqual(0);
    expect(a.r).toBeLessThanOrEqual(600);
    for (const b of boxes.slice(i + 1)) expect(a.l < b.r && a.r > b.l && Math.abs(a.y - b.y) < 16).toBe(false);
  }
});
