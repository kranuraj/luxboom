import { expect, test } from "@playwright/test";
import { buildIndex, goodPick, inPick, livePick, NO_THEMES } from "@/lib/theme-tags";

const theme = (id: number, name: string, rank: number, symbols: string[]) => ({ id, name, rank, score: 100 - rank, state: "leading" as const, symbols });
const index = buildIndex([theme(1, "Power", 3, ["TATAPOWER", "NTPC"]), theme(2, "EV", 1, ["TATAPOWER", "EXIDEIND"]), theme(3, "Banks", 2, ["SBIN", "SBIN"])]);
const passes = (symbol: string, inc: number[], exc: number[] = []) => inPick(index.of.get(symbol), { inc, exc });

test("a stock lists all its themes, the strongest first", () => {
  expect(index.list.map((t) => t.name)).toEqual(["EV", "Banks", "Power"]);
  expect(index.of.get("TATAPOWER")?.map((t) => t.name)).toEqual(["EV", "Power"]);
  expect(index.of.get("SBIN")).toHaveLength(1);
});

test("the filter shows stocks in any picked theme and hides those left out", () => {
  expect(passes("NTPC", [1])).toBe(true);
  expect(passes("SBIN", [1])).toBe(false);
  expect(passes("SBIN", [1, 3])).toBe(true);
  // Leaving a theme out wins, and keeps stocks that are in no theme.
  expect(passes("TATAPOWER", [2], [1])).toBe(false);
  expect(passes("EXIDEIND", [2], [1])).toBe(true);
  expect(passes("NOTHEME", [], [1])).toBe(true);
  expect(passes("NOTHEME", [1])).toBe(false);
  expect(passes("NOTHEME", [])).toBe(true);
});

test("a deleted theme, or no themes at all, never hides stocks", () => {
  expect(livePick({ inc: [99], exc: [1] }, index)).toEqual({ inc: [], exc: [1] });
  expect(livePick({ inc: [1], exc: [] }, null)).toEqual(NO_THEMES);
  expect(goodPick({ inc: [1], exc: [] })).toBe(true);
  expect(goodPick({ inc: "x" } as never)).toBe(false);
});
