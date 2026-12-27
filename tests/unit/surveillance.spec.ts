import { expect, test } from "@playwright/test";
import { measures } from "../../lib/surveillance";

const names = (f: Parameters<typeof measures>[0]) => measures(f).map((m) => m.short);

test("surveillance: the most serious names the badge, and trade-to-trade is said once", () => {
  expect(names({ esm: 1, t2t: true })).toEqual(["ESM 1"]);
  expect(names({ t2t: true })).toEqual(["T2T"]);
  expect(names({ st: 1, t2t: true })).toEqual(["ASM ST 1", "T2T"]);
  expect(names({ gsm: 0, lt: 4, ibc: true, t2t: true, bz: true })).toEqual(["IBC", "GSM 0", "ASM LT 4", "BZ"]);
  expect(names({})).toEqual([]);
});
