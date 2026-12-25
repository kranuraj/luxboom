import { expect, test } from "@playwright/test";
import { barOn, bookDate, canEdit, cleanEntry, dayOf, snapshot } from "../../lib/model-book";

const DAY = 86_400_000;
const start = Date.UTC(2026, 0, 5); // a Monday
const time = Array.from({ length: 200 }, (_, i) => start + (Math.floor(i / 5) * 7 + (i % 5)) * DAY);
const close = time.map((_, i) => 100 + i);
const c = { time, open: close.map((v) => v - 1), high: close.map((v) => v + 2), low: close.map((v) => v - 3), close };

test("model book: a day finds its candle, a weekend the Friday before, an older day none", () => {
  expect(barOn(time, dayOf(time[42]))).toBe(42);
  expect(barOn(time, "2026-01-10")).toBe(4); // Saturday
  expect(barOn(time, "2026-01-04")).toBe(-1);
  expect(barOn(time, "2030-01-01")).toBe(199);
});

test("model book: what happened next counts only the candles after the day", () => {
  const s = snapshot(c, 100, "D"); // close 200; the next 60 reach 262, and start at a low of 198
  expect([s.best, s.worst, s.seen]).toEqual([31, -1, 60]);
  expect(snapshot(c, 100, "W").seen).toBe(26);
  const last = snapshot(c, 199, "D");
  expect([last.best, last.worst, last.seen]).toEqual([null, null, 0]);
  // The picture: 60 candles up to the day, 30 after, small enough for the database's limit.
  expect(s.pic!.at).toBe(59);
  expect(s.pic!.b.length).toBe(90 * 4);
  expect(Math.min(...s.pic!.b)).toBe(0);
  expect(Math.max(...s.pic!.b)).toBe(999);
  expect(cleanEntry({ id: "a", symbol: "ABB", day: "2026-05-12", folder: "VCP", ...s })?.pic).toEqual(s.pic);
});

test("model book: odd rows don't break the page; members can't edit shared examples", () => {
  expect(cleanEntry(null)).toBeNull();
  expect(cleanEntry({ id: "a", symbol: "ABB", day: "soon" })).toBeNull();
  const e = cleanEntry({ id: "a", symbol: "ABB", day: "2024-05-12", tf: "X", pic: { at: 1, b: ["x"] }, shared: true })!;
  expect([e.tf, e.pic, e.folder]).toEqual(["D", null, "Other"]);
  expect(canEdit(e, false)).toBe(false);
  expect(canEdit(e, true)).toBe(true);
  expect(canEdit({ ...e, shared: false }, false)).toBe(true);
  expect(bookDate(e.day)).toBe("12 May 2024");
});
