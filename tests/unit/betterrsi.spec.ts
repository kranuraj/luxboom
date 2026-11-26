import { expect, test } from "@playwright/test";
import { betterRsi } from "@/lib/chart/betterrsi";
import { rsi } from "@/lib/chart/rsi";
import { loadFixtures, toCandles } from "./fixtures";

test("Better RSI: a close above the RSI 50 line is exactly an RSI above 50; zones at 70 / 30", () => {
  let checked = 0;
  for (const f of loadFixtures()) {
    const c = toCandles(f.candles);
    const b = betterRsi(c);
    const r = rsi(c).rsi;
    for (let i = 20; i < c.close.length; i++) {
      if (!Number.isFinite(b.level[i]) || !Number.isFinite(r[i]) || Math.abs(r[i] - 50) < 1e-6) continue;
      expect(c.close[i] > b.level[i], `${f.symbol} bar ${i}`).toBe(r[i] > 50);
      expect(b.zone[i]).toBe(r[i] > 70 ? "o" : r[i] < 30 ? "u" : "");
      checked++;
    }
  }
  expect(checked).toBeGreaterThan(1000);
});
