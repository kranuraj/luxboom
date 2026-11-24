import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { dayToTime, type Candles } from "@/lib/chart/types";

const DIR = path.join(__dirname, "..", "fixtures", "charts");

export interface FixtureCandles {
  date: string[];
  open: number[];
  high: number[];
  low: number[];
  close: number[];
  volume: number[];
}
export interface EngineSignal {
  kind: "green_dot" | "breakout";
  index: number;
  dot_index: number;
  shade: "dark" | "light";
}
export interface Fixture {
  symbol: string;
  candles: FixtureCandles;
  signals: EngineSignal[];
  weekly: { candles: FixtureCandles; signals: EngineSignal[] };
  info: { ema_order: string | null; adr_pct: number | null; rsi: number | null; from_high52: number | null; channel: [number, number, number] | null };
  benchmark?: { date: string[]; close: (number | null)[] };
  rs?: { day: string; ts: number | null; ms: number | null; rs_nh: boolean; rs_before: boolean; bg: boolean; bg_started: boolean; trend_up: boolean; strong_bull: boolean }[];
}

export function loadFixtures(): Fixture[] {
  return readdirSync(DIR)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => JSON.parse(readFileSync(path.join(DIR, f), "utf8")) as Fixture);
}

const n = (v: number | null) => (v === null ? NaN : v);

export function toCandles(c: FixtureCandles): Candles {
  return {
    time: c.date.map(dayToTime),
    open: c.open.map(n),
    high: c.high.map(n),
    low: c.low.map(n),
    close: c.close.map(n),
    volume: c.volume.map(n),
  };
}
