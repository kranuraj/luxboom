/** Daily (or weekly) candles, oldest first. `time` is the session date at 00:00 UTC, in ms. */
export interface Candles {
  time: number[];
  open: number[];
  high: number[];
  low: number[];
  close: number[];
  volume: number[];
}

export type Timeframe = "D" | "W" | "M";

export const dayToTime = (day: string) => Date.parse(`${day}T00:00:00Z`);
export const timeToDay = (t: number) => new Date(t).toISOString().slice(0, 10);
