import { expect, test } from "@playwright/test";
import { okFilters, okFno } from "@/lib/feeds-server";

test("shared RS cache: only well-formed filters from the browser are accepted", () => {
  expect(okFilters({ ts: { mode: "any" }, ms: { mode: "min", min: 10 }, flags: ["rsNh", "bg"] })).toEqual({
    ts: { mode: "any" },
    ms: { mode: "min", min: 10 },
    flags: ["bg", "rsNh"],
  });
  expect(okFilters({ ts: { mode: "any" }, ms: { mode: "any" }, flags: ["rs_nh); drop table"] })).toBeNull();
  expect(okFilters({ ts: { mode: "min", min: "1" }, ms: { mode: "any" }, flags: [] })).toBeNull();
  expect(okFilters({ ts: { mode: "between", min: 1, max: Infinity }, ms: { mode: "any" }, flags: [] })).toBeNull();
  expect(okFilters(null)).toBeNull();
  expect(okFno(null)).toBeNull();
  expect(okFno(["TCS", "INFY", "TCS"])).toEqual(["INFY", "TCS"]);
  expect(okFno(["TCS'--"])).toBeUndefined();
  expect(okFno("TCS")).toBeUndefined();
});

test("shared RS cache: rating filters are kept only for known periods and steps, in one order", () => {
  const base = { ts: { mode: "any" }, ms: { mode: "any" }, flags: [] };
  expect(okFilters({ ...base, ratings: { m12: 80, m1: 90, days: 60, x: 1 } })!.ratings).toEqual({ m1: 90, m12: 80, days: 60 });
  expect(okFilters({ ...base, ratings: { m1: 13, m3: "80" } })).toEqual(base);
  expect(okFilters({ ...base, ratings: "m1" })).toEqual(base);
});
