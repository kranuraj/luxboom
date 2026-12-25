import { expect, test } from "@playwright/test";
import { inManyScans } from "@/lib/scans";

const scans = [{ id: 7, name: "VCP" }, { id: 3, name: "Stage 2" }, { id: 9, name: "LuxLead" }];
const hit = (screener_id: number, symbol: string, chg: number, info = {}) => ({ screener_id, symbol, exchange: "NSE", info: { close: 10, chg, ...info } });

test("In many scans: two or more, most scans first, names in the picker's order", () => {
  const list = inManyScans(
    [hit(3, "B", 5), hit(7, "B", 5), hit(9, "A", 1), hit(3, "A", 1, { st: true, weeks: 4 }), hit(7, "A", 1), hit(7, "ONE", 9), hit(3, "C", 8), hit(9, "C", 8), hit(3, "C", 8), hit(99, "ONE", 9)],
    scans,
  );
  expect(list.map((h) => h.symbol)).toEqual(["A", "C", "B"]);
  expect(list[0].scans!.map((s) => s.name)).toEqual(["VCP", "Stage 2", "LuxLead"]);
  expect(list[0].info).toEqual({ close: 10, chg: 1, st: true, r70: undefined });
  expect(list[1].scans).toHaveLength(2);
});
