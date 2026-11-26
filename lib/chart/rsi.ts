import "server-only";
import type { Candles } from "./types";

// RSI (Wilder, 14) on closes, with a 14-bar simple average of it as the signal line.
export const RSI_LEN = 14;

export function rsi(c: Candles, len = RSI_LEN): { rsi: number[]; ma: number[] } {
  const n = c.close.length;
  const out = new Array<number>(n).fill(NaN);
  const ma = new Array<number>(n).fill(NaN);
  let up = 0;
  let down = 0;
  for (let i = 1; i < n; i++) {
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
    out[i] = down === 0 ? (up === 0 ? 50 : 100) : 100 - 100 / (1 + up / down);
  }
  let sum = 0;
  let count = 0;
  for (let i = 0; i < n; i++) {
    if (!Number.isFinite(out[i])) continue;
    sum += out[i];
    count++;
    if (count > len) sum -= out[i - len];
    if (count >= len) ma[i] = sum / len;
  }
  return { rsi: out, ma };
}
