import { expect, test } from "@playwright/test";
import { healthSentence, onLatestDay } from "@/lib/today";
import type { MarketHealth } from "@/lib/themes";

const health = (highs: boolean, above50: boolean, a50: number | null) => ({ a50: [a50], checks: { highs, above50 } }) as unknown as MarketHealth;

test("the market in a sentence follows the checks", () => {
  expect(healthSentence(health(false, false, 26.4))).toBe("Over the last 5 sessions, more stocks made new lows than highs, and only 26% of stocks are above their 50-day average.");
  expect(healthSentence(health(true, true, 67))).toBe("Over the last 5 sessions, more stocks made new highs than lows, and 67% of stocks are above their 50-day average.");
  expect(healthSentence(health(true, false, 41))).toBe("Over the last 5 sessions, more stocks made new highs than lows, but only 41% of stocks are above their 50-day average.");
  expect(healthSentence(health(true, true, null))).toBe("Over the last 5 sessions, more stocks made new highs than lows.");
});

test("counts only the latest day", () => {
  expect(onLatestDay(["2026-12-24", null, "2026-12-23", "2026-12-24"])).toEqual({ day: "2026-12-24", n: 2 });
  expect(onLatestDay([])).toBeNull();
});
