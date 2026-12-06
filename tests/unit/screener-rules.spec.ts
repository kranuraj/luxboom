import { expect, test } from "@playwright/test";
import { describe, parseRule, skipped } from "@/lib/screeners/rules";

test("Screener rules: Chartink syntax, days ago, weekly, arithmetic", () => {
  const r = parseRule("( {cash} ( latest close > latest ema( latest close , 50 ) and weekly ema( weekly close , 13 ) > weekly ema( weekly close , 26 ) and 20 days ago ema( close , 13 ) > 1.1 * sma( close , 50 ) ) )");
  expect(skipped(r)).toEqual([]);
  expect(describe(r)).toEqual(["close > EMA 50", "weekly EMA 13 > weekly EMA 26", "EMA 13 20 days ago > (1.1 × SMA 50)"]);
});

test("Screener rules: owner's VCP screener 1 (weekly trend template)", () => {
  const r = parseRule(`weekly ema(weekly close, 13) > weekly ema(weekly close, 26)
weekly ema(weekly close, 26) > weekly sma(weekly close, 50)
weekly sma(weekly close, 40) > 5 weeks ago weekly sma(weekly close, 40)
weekly sma(weekly close, 40) > 10 weeks ago weekly sma(weekly close, 40)
close >= 1.3 * 50 week low
close >= 0.75 * 50 week high
close > sma(close, 50)
(weekly wma(weekly close, 8) - weekly sma(weekly close, 8)) * 6 / 29 < 0.5
close > 10`);
  expect(skipped(r)).toEqual([]);
  const d = describe(r);
  expect(d).toContain("weekly SMA 40 > weekly SMA 40 5 weeks ago");
  expect(d).toContain("close ≥ (1.3 × weekly lowest 50 of weekly low)");
});

test("Screener rules: TradingView-style ranges; unknown fields skipped, not guessed", () => {
  const r = parseRule(`Price 50 - 15,000
RSI (14) between 50 and 75
EMA(50) > EMA(200)
Volume >= 2000
Market cap 1,000 - 3,50,000 Cr
Promoter holding >= 20%
ADX (14) >= 10`);
  expect(skipped(r).map((t) => t.split(" ")[0].toLowerCase())).toEqual(["market", "promoter"]);
  expect(describe(r)).toEqual(expect.arrayContaining(["close ≥ 50", "close ≤ 15000", "RSI 14 ≥ 50", "RSI 14 ≤ 75", "EMA 50 > EMA 200", "volume ≥ 2000", "ADX 14 ≥ 10"]));
});

test("Screener rules: plain words and or-groups", () => {
  const r = parseRule("close above sma 200 and (rsi(14) > 70 or rsi(14) < 30)");
  expect(skipped(r)).toEqual([]);
  expect(describe(r)).toEqual(["close > SMA 200", "(RSI 14 > 70) or (RSI 14 < 30)"]);
});
