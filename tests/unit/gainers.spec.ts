import { expect, test } from "@playwright/test";
import { pickGainers, type ScanStock } from "../../lib/gainers";

const stock = (symbol: string, close: number, change: number, more: Partial<ScanStock> = {}): ScanStock => ({ symbol, name: symbol, close, change, rvol: 2, fromHigh: -10, ...more });
const DAY = "2026-12-24";
const scan = (at: string, stocks: ScanStock[], day = DAY) => ({ day, at: `${DAY}T${at}Z`, stocks });

test("gainers: biggest first; falling, very cheap, thinly traded and SME stocks are left out", () => {
  const stocks = [stock("A", 100, 4), stock("B", 100, 9), stock("DOWN", 100, -3), stock("CHEAP", 8, 19), stock("THIN", 100, 15), stock("SME", 100, 12)];
  const prices = { A: [100, 4, 101, 96, 50], B: [100, 9, 101, 91, 80], THIN: [100, 15, 100, 90, 0.4], SME: [100, 12, 100, 90], CHEAP: [8, 19, 8, 7, 90], DOWN: [100, -3, 104, 99, 90] };
  const g = pickGainers(scan("12:00:00", stocks), { day: DAY, at: `${DAY}T10:05:00Z`, prices }, {})!;
  expect(g.rows.map((r) => r.symbol)).toEqual(["B", "A"]);
  expect(g.at).toBeNull(); // the evening scan is newer: its closing prices, with the day's value traded
  expect(g.rows[0].value).toBe(80);
});

test("gainers: newer NSE prices win, the distance to the high follows them, yesterday's volume is not shown", () => {
  const live = { day: "2026-12-28", at: "2026-12-28T05:05:00Z", prices: { A: [120, 20, 120, 99, 50] } };
  const g = pickGainers(scan("12:00:00", [stock("A", 100, 4)]), live, { A: 20 })!;
  expect(g.day).toBe("2026-12-28");
  expect(g.rows[0]).toMatchObject({ price: 120, change: 20, high: 0, rvol: null, limit: true });
  // Off its high of the day: not stuck at the limit.
  expect(pickGainers(scan("12:00:00", [stock("A", 100, 4)]), { ...live, prices: { A: [119.8, 19.8, 120, 99, 50] } }, { A: 20 })!.rows[0].limit).toBe(false);
});

test("gainers: before any value traded is stored, the list still shows", () => {
  const g = pickGainers(scan("12:00:00", [stock("A", 100, 4)]), { day: DAY, at: `${DAY}T10:05:00Z`, prices: { A: [100, 4, 101, 96] } }, {})!;
  expect(g.rows).toHaveLength(1);
  expect(pickGainers(null, null, {})).toBeNull();
});
