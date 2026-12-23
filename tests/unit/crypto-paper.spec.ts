import { expect, test } from "@playwright/test";
import { type Days, paperRun } from "@/lib/crypto-paper";

const DAY = 86_400_000;
// 50 flat days at 100, then the closes given; each day opens at the close before it.
const days = (...then: number[]): Days => {
  const close = [...Array(50).fill(100), ...then];
  return { time: close.map((_, i) => i * DAY), open: close.map((c, i) => close[i - 1] ?? c), close };
};

test("crypto paper: buys the day after a close above the average, sells the day after one below, with costs", () => {
  const r = paperRun(days(110, 120, 90, 95), 50 * DAY, 54 * DAY)!;
  expect(r.trades).toHaveLength(1);
  expect(r.trades[0]).toMatchObject({ bought: 51 * DAY, buy: 110, sold: 53 * DAY, sell: 90 });
  const kept = (90 / 110) * 0.999 * 0.999;
  expect(r.value).toBeCloseTo(100_000 * kept, 4);
  expect(r.afterTax).toBeCloseTo(r.ret, 8); // a loss: no tax, no relief
  expect(r.worst).toBeCloseTo((1 - (90 / 120) * 0.999) * 100, 6); // the sale costs too
  expect(r.hold).toBeCloseTo((0.95 * 0.999 - 1) * 100, 6);
});

test("crypto paper: the day still forming never decides a trade, and an open win is taxed in the estimate", () => {
  const forming = paperRun(days(110), 50 * DAY, 50 * DAY + 1)!;
  expect(forming.above).toBe(false);
  expect(forming.trades).toHaveLength(0);
  const open = paperRun(days(110, 132), 50 * DAY, 51 * DAY + 1)!;
  expect(open.trades[0].sold).toBeNull();
  expect(open.ret).toBeCloseTo((1.2 * 0.999 - 1) * 100, 6);
  expect(open.afterTax).toBeCloseTo(open.ret * 0.688, 6);
});

test("crypto paper: before its first day nothing is bought, and too little history gives nothing", () => {
  const r = paperRun(days(110, 120), 99 * DAY, 60 * DAY)!;
  expect(r).toMatchObject({ started: false, above: true, value: 100_000, ret: 0, hold: 0, trades: [] });
  expect(paperRun({ time: [0], open: [1], close: [1] }, 0, 9 * DAY)).toBeNull();
});
