import { expect, test } from "@playwright/test";
import { aura } from "@/lib/chart/aura";
import { loadFixtures, toCandles } from "./fixtures";

test("LuxSuper: upper edge stays above the lower edge", () => {
  for (const f of loadFixtures()) {
    const a = aura(toCandles(f.candles));
    a.hi.forEach((h, i) => { if (Number.isFinite(h)) expect(h).toBeGreaterThanOrEqual(a.lo[i]); });
  }
});
