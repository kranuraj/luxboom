import { expect, test } from "@playwright/test";
import { healthSentence, onLatestDay, risingThemes, themeReason } from "@/lib/today";
import type { MarketHealth, Theme } from "@/lib/themes";

const health = (highs: boolean, above50: boolean, a50: number | null) => ({ a50: [a50], checks: { highs, above50 } }) as unknown as MarketHealth;

test("the market in a sentence follows the checks", () => {
  expect(healthSentence(health(false, false, 26.4))).toBe("New lows lead new highs. Only 26% of stocks are above their 50-day average.");
  expect(healthSentence(health(true, true, 67))).toBe("New highs lead new lows. 67% of stocks are above their 50-day average.");
  expect(healthSentence(health(true, false, 41))).toBe("New highs lead new lows. Only 41% of stocks are above their 50-day average.");
  expect(healthSentence(health(true, true, null))).toBe("New highs lead new lows.");
});

test("counts only the latest day", () => {
  expect(onLatestDay(["2026-12-24", null, "2026-12-23", "2026-12-24"])).toEqual({ day: "2026-12-24", n: 2 });
  expect(onLatestDay([])).toBeNull();
});

test("strongest themes: only those gaining strength, in the Themes tab's order, each with a reason", () => {
  const theme = (id: number, rank: number, state: Theme["state"], more: Partial<Theme> = {}) => ({ id, rank, state, score: 100 - rank, rankW: rank, breadth50: 60, ...more }) as Theme;
  const all = [theme(1, 1, "fading"), theme(4, 4, "emerging"), theme(2, 2, "leading"), theme(3, 3, "lagging")];
  expect(risingThemes(all).map((t) => t.id)).toEqual([2, 4]);
  expect(themeReason(all[2], 2)).toBe("2 setups · 60% above 50-day");
  expect(themeReason(theme(5, 5, "leading", { rankW: 9 }), 0)).toBe("Up 4 places · 60% above 50-day");
  expect(themeReason(theme(6, 6, "leading", { rankW: null }), 0)).toBe("60% above 50-day");
});
