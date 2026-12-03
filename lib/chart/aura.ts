import "server-only";
import { ema } from "./pine";
import type { Candles } from "./types";

// LuxRail: a soft channel from smoothed highs and lows. Only the finished edges leave the server.
const LEN = 47;

export function aura(c: Candles): { hi: number[]; lo: number[] } {
  return { hi: ema(c.high, LEN), lo: ema(c.low, LEN) };
}
