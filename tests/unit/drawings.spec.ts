import { expect, test } from "@playwright/test";
import { mergeDrawings } from "@/lib/chart/drawings";
import type { SavedDrawing } from "@/components/chart/tools";

const line = (v: number, extra: Partial<SavedDrawing> = {}): SavedDrawing => ({ name: "horizontalStraightLine", points: [{ t: 1, v }], ...extra });
const [a, b, c, d] = [1, 2, 3, 4].map((v) => line(v));

test("drawings: nothing to merge when no other device saved", () => {
  expect(mergeDrawings([a, b], [a, b, c], [a, b])).toBeNull();
  expect(mergeDrawings([a, b], [a], [a, b])).toBeNull(); // deleted here
  expect(mergeDrawings([a], [a, b], [a, b])).toBeNull(); // already saved
});

test("drawings: another device's additions, moves and deletions are kept", () => {
  expect(mergeDrawings([a], [a, b], [a, c])).toEqual([a, b, c]);
  expect(mergeDrawings([a, b], [a, b, c], [d, b])).toEqual([b, c, d]); // a moved to d there
  expect(mergeDrawings([a, b], [a, b, c], [b])).toEqual([b, c]);
});

test("drawings: the database's field order doesn't make a drawing look changed", () => {
  const mine = line(1, { lock: true, text: "x" });
  const stored = { text: "x", points: [{ v: 1, t: 1 }], lock: true, name: "horizontalStraightLine" } as SavedDrawing;
  expect(mergeDrawings([mine], [mine, b], [stored])).toBeNull();
});
