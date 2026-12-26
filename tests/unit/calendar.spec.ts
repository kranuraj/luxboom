import { expect, test } from "@playwright/test";
import { band, comingDay, type Ipo, resultsAhead, stageOf, toCalendar } from "../../lib/calendar";
import { amount, sizeOf } from "../../lib/position";

const TODAY = "2026-12-28";

test("results: the member's own first, then as stored, within the days asked for", () => {
  const r = (symbol: string, day: string) => ({ symbol, name: symbol, day });
  const all = [r("BIG", "2026-12-30"), r("PAST", "2026-12-24"), r("FAR", "2027-01-04"), r("MINE", "2027-01-03"), r("SMALL", TODAY)];
  expect(resultsAhead(all, TODAY, 7, (s) => s === "MINE").map((x) => x.symbol)).toEqual(["MINE", "BIG", "SMALL"]);
});

test("IPOs: each stage, and gone once listed", () => {
  const i = (open: string, close: string, lists: string | null): Ipo => ({ symbol: "A", name: "A", sme: false, open, close, price: [], lists, sure: false });
  expect(stageOf(i("2026-12-18", "2026-12-22", TODAY), TODAY)).toBe("today");
  expect(stageOf(i("2026-12-22", "2026-12-24", "2026-12-30"), TODAY)).toBe("listing");
  expect(stageOf(i(TODAY, "2026-12-30", "2027-01-04"), TODAY)).toBe("open");
  expect(stageOf(i("2026-12-29", "2026-12-31", "2027-01-05"), TODAY)).toBe("soon");
  expect(stageOf(i("2026-12-18", "2026-12-21", "2026-12-24"), TODAY)).toBeNull();
  expect(stageOf(i("2026-12-15", "2026-12-18", null), TODAY)).toBe("listing");
});

test("the stored row: short names, and nothing once it is days old", () => {
  const row = { as_of: "2026-12-26T14:33:00Z", results: [["TCS", "Tata Consultancy Services Limited", TODAY, 900]] as [string, string, string, number][], ipos: [] };
  expect(toCalendar(row, Date.parse("2026-12-28T04:00:00Z"))?.results).toEqual([{ symbol: "TCS", name: "Tata Consultancy Services", day: TODAY }]);
  expect(toCalendar(row, Date.parse("2027-01-02T04:00:00Z"))).toBeNull();
  expect([band([1512, 1539.5]), band([81]), band([])]).toEqual(["₹1,512–1,539.5", "₹81", ""]);
  expect([comingDay(TODAY, TODAY), comingDay("2026-12-29", TODAY), comingDay("2026-12-30", TODAY)]).toEqual(["Today", "Tomorrow", "Wed 30 Dec"]);
});

test("position size: the loss stays within the risk, and the cost within the capital", () => {
  expect(sizeOf({ capital: 500_000, risk: 1, buy: 250, stop: 240 })).toEqual({ shares: 500, cost: 125_000, ofCapital: 25, loss: 5000, capped: false });
  expect(sizeOf({ capital: 100_000, risk: 1, buy: 250, stop: 249 })).toMatchObject({ shares: 400, cost: 100_000, loss: 400, capped: true });
  // Decimals that don't add up exactly still give the full number.
  expect(sizeOf({ capital: 100_000, risk: 1, buy: 100.3, stop: 100.2 })).toMatchObject({ shares: 997, capped: true });
  expect(sizeOf({ capital: 10_000, risk: 1, buy: 50.3, stop: 50.1 })).toMatchObject({ shares: 198 });
  expect(sizeOf({ capital: 100_000, risk: 0.3, buy: 10.3, stop: 10 })).toMatchObject({ shares: 1000 });
  expect(sizeOf({ capital: null, risk: 1, buy: 250, stop: 250 })).toMatch(/below the buy price/);
  expect(sizeOf({ capital: 100, risk: 1, buy: 250, stop: 240 })).toMatch(/more than your capital/);
  expect(sizeOf({ capital: 10_000, risk: 1, buy: 5000, stop: 4000 })).toMatch(/risks more/);
  expect(sizeOf({ capital: 10_000, risk: 1, buy: null, stop: 4000 })).toBeNull();
});

test("amounts are read with commas, and nothing else passes", () => {
  expect(["5,00,000", "₹ 250.50", "1%", ".5", "12."].map(amount)).toEqual([500_000, 250.5, 1, 0.5, 12]);
  expect(["", "0", "-5", "abc", "1.2.3", "1e5"].map(amount)).toEqual([null, null, null, null, null, null]);
});
