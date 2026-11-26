import "server-only";
import type { Candles } from "./types";

// Better RSI: RSI (Wilder, 14) shown on the price chart.
//  - The RSI 50 line: the close at which this bar's RSI would be exactly 50, from the previous bar's
//    average gain and loss. A close above the line means RSI is above 50, and below it, below 50.
//  - Zones: "o" overbought (RSI above 70), "u" oversold (below 30), "" otherwise.
export const BRSI_LEN = 14;

export type BetterRsi = { level: number[]; zone: string[]; above: boolean | null };

export function betterRsi(c: Candles, len = BRSI_LEN): BetterRsi {
  const n = c.close.length;
  const level = new Array<number>(n).fill(NaN);
  const zone = new Array<string>(n).fill("");
  let up = 0;
  let down = 0;
  let rsi = NaN;
  for (let i = 1; i < n; i++) {
    // The line for bar i uses the averages up to bar i - 1 (known before bar i closes).
    if (i > len) level[i] = c.close[i - 1] + (len - 1) * (down - up);
    const d = c.close[i] - c.close[i - 1];
    const g = d > 0 ? d : 0;
    const l = d < 0 ? -d : 0;
    if (i <= len) {
      up += g / len;
      down += l / len;
      if (i < len) continue;
    } else {
      up = (up * (len - 1) + g) / len;
      down = (down * (len - 1) + l) / len;
    }
    rsi = down === 0 ? (up === 0 ? 50 : 100) : 100 - 100 / (1 + up / down);
    zone[i] = rsi > 70 ? "o" : rsi < 30 ? "u" : "";
  }
  return { level, zone, above: Number.isFinite(rsi) ? rsi > 50 : null };
}
