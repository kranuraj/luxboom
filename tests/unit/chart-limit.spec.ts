import { expect, test } from "@playwright/test";
import { openedAgain } from "@/lib/chart/build";

test("the same chart within ten minutes counts once towards the hourly limit, up to five times over", () => {
  const t = 1_000_000;
  expect(openedAgain("u1", "NSE:TCS:D", t)).toBe(false);
  expect(openedAgain("u2", "NSE:TCS:D", t)).toBe(false); // another member
  expect(openedAgain("u1", "NSE:TCS:W", t)).toBe(false); // another chart
  for (let i = 1; i <= 5; i++) expect(openedAgain("u1", "NSE:TCS:D", t + i)).toBe(true);
  expect(openedAgain("u1", "NSE:TCS:D", t + 6)).toBe(false); // the sixth counts
  expect(openedAgain("u1", "NSE:TCS:W", t + 11 * 60_000)).toBe(false);
});
