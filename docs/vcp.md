# VCP (volatility contraction pattern): what LuxBoom draws

Study notes behind `lib/chart/patterns.ts` (`vcps`) and the "VCP" switch in Candle patterns.

## The idea (Mark Minervini)
A stock in a Stage 2 uptrend pauses in a base. Inside the base, each pullback ("contraction", written
T) is shallower than the one before (for example 25% → 12% → 6% → 3%), lows hold or rise, and volume
dries up as sellers run out. The last, tightest contraction sets the **pivot**: the high it started
from. The buy point is a close above the pivot, ideally on volume well above average. Shorthand:
"14W 24/5 3T" = 14-week base, deepest pullback 24%, last 5%, 3 contractions.

References: Minervini, *Trade Like a Stock Market Wizard* and *Think & Trade Like a Champion*;
ChartMill, The Complete VCP Guide; TradingView scripts "Volatility Contraction Pattern" (closed),
"Volatility Contraction Pattern [AGPro Series]" (zigzag + ATR + volume dry-up readiness score),
"VCP Pattern with Pocket Pivots"; the owner's two screeners (Chartink-style trend template; "VCP
Hiren Gabani").

## What the chart finds (about 20% leeway, so near-VCPs are suggested too)
1. **Swings:** a zigzag that turns on a 3% or 1.5 × ATR(14) reversal (whichever is larger).
2. **Base:** from a swing high (the left high), 2 to 6 contractions, 10 to 300 bars long.
3. **Contractions:** the first 6–50% deep; each no deeper than 1.2 × the previous; the last 15% or less
   and at most 0.7 × the first; lows no more than 2% under the previous low; each rally tops out at or
   under the one before (3% leeway) and never above the left high (3%).
4. **Uptrend before:** the left high at least 25% above the low of the 120 bars before it, over its
   50-day average.
5. **Trend template where the base ends** (owner's screener, daily form): close within 25% of the
   52-week high and at least 30% above the 52-week low; over the 50-day average (3% leeway); 50-day over
   200-day; 200-day rising over the last month.
6. **Volume dries up:** the last contraction's average volume under the first's.
7. **Breakout:** the first close above the pivot within 30 bars of the last low (a close under that low
   first cancels it). Breakout volume ≥ 1.4 × the 50-day average is shown as "BO 1.7×V".
   Before the breakout the pattern is drawn lighter as "VCP?".

## On the chart
Pencil line through the swings, each contraction's depth under its low, the pivot dashed, "VCP 3T"
over the left high, BO under the breakout candle. Switch and colour: Candle patterns → VCP.
