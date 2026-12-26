import { expect, test } from "@playwright/test";
import { inManyScans, inOrder } from "@/lib/scans";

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

test("a scan's order: patterns by day then move, 3 weeks tight by how near the high is", () => {
  const one = (symbol: string, info: object) => ({ symbol, exchange: "NSE", info });
  const names = (l: ReturnType<typeof one>[]) => l.sort(inOrder).map((h) => h.symbol);
  expect(names([one("OLD", { range: 80, days: 2, chg: 9 }), one("LOW", { range: 70, days: 0, chg: 1 }), one("TOP", { range: 60, days: 0, chg: 4 })])).toEqual(["TOP", "LOW", "OLD"]);
  expect(names([one("FAR", { to: 6, chg: 9 }), one("PAST", { to: -0.4, chg: 1 }), one("NEAR", { to: 1, chg: 2 })])).toEqual(["PAST", "NEAR", "FAR"]);
  expect(names([one("LOOSE", { width: 66, chg: 9 }), one("TIGHT", { width: 40, chg: 1 })])).toEqual(["TIGHT", "LOOSE"]);
  expect(names([one("A", { chg: 1, days: 0 }), one("B", { chg: 3, days: 4 })])).toEqual(["B", "A"]);
});
