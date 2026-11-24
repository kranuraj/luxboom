import "server-only";
// Pine Script built-ins, reproduced the way scanner/rs.py does (verified against TradingView):
// - ta.ema / ta.rma are seeded with the SMA of the first `length` values; a gap (NaN) restarts them.
// - ta.sma / ta.highest / ta.lowest / ta.stdev need a full window of values (ta.stdev: population).
// - ta.crossover(a, b): a > b now and a <= b on the previous bar.
// Missing values are NaN throughout.

export type Series = number[];

const isNum = (v: number) => !Number.isNaN(v);

export function ema(values: Series, length: number, alpha?: number): Series {
  const a = alpha ?? 2 / (length + 1);
  const out = new Array<number>(values.length).fill(NaN);
  let prev = NaN;
  let run = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (!isNum(v)) {
      run = 0;
      prev = NaN;
      continue;
    }
    if (!isNum(prev)) {
      run++;
      if (run >= length) {
        let s = 0;
        for (let k = i - length + 1; k <= i; k++) s += values[k];
        prev = s / length;
        out[i] = prev;
      }
      continue;
    }
    prev = a * v + (1 - a) * prev;
    out[i] = prev;
  }
  return out;
}

export const rma = (values: Series, length: number) => ema(values, length, 1 / length);

/** Rolling window helper: fn gets the window's values once it holds `length` real numbers. */
function rolling(values: Series, length: number, fn: (w: number[]) => number): Series {
  const out = new Array<number>(values.length).fill(NaN);
  for (let i = length - 1; i < values.length; i++) {
    const w: number[] = [];
    for (let k = i - length + 1; k <= i; k++) if (isNum(values[k])) w.push(values[k]);
    if (w.length >= length) out[i] = fn(w);
  }
  return out;
}

export function sma(values: Series, length: number): Series {
  return rolling(values, length, (w) => w.reduce((s, v) => s + v, 0) / w.length);
}

export function highest(values: Series, length: number): Series {
  return rolling(values, length, (w) => Math.max(...w));
}

export function lowest(values: Series, length: number): Series {
  return rolling(values, length, (w) => Math.min(...w));
}

export function stdev(values: Series, length: number): Series {
  return rolling(values, length, (w) => {
    const m = w.reduce((s, v) => s + v, 0) / w.length;
    return Math.sqrt(w.reduce((s, v) => s + (v - m) * (v - m), 0) / w.length);
  });
}

/** Rolling sum treating NaN as 0 once the window exists (Pine's math.sum over a 0/value series). */
export function sum(values: Series, length: number): Series {
  const out = new Array<number>(values.length).fill(NaN);
  for (let i = length - 1; i < values.length; i++) {
    let s = 0;
    for (let k = i - length + 1; k <= i; k++) s += isNum(values[k]) ? values[k] : 0;
    out[i] = s;
  }
  return out;
}

export function shift(values: Series, n = 1): Series {
  return values.map((_, i) => (i - n >= 0 && i - n < values.length ? values[i - n] : NaN));
}

export function rsi(close: Series, length = 14): Series {
  const change = close.map((c, i) => (i === 0 ? NaN : c - close[i - 1]));
  const up = rma(change.map((c) => (isNum(c) ? Math.max(c, 0) : NaN)), length);
  const down = rma(change.map((c) => (isNum(c) ? Math.max(-c, 0) : NaN)), length);
  return up.map((u, i) => {
    const d = down[i];
    if (!isNum(u) || !isNum(d)) return NaN;
    if (d === 0) return 100;
    if (u === 0) return 0;
    return 100 - 100 / (1 + u / d);
  });
}

/** ta.crossover(a, b) on two series. */
export function crossover(a: Series, b: Series): boolean[] {
  return a.map((v, i) => i > 0 && v > b[i] && a[i - 1] <= b[i - 1]);
}

/** ta.crossunder(a, b) on two series. */
export function crossunder(a: Series, b: Series): boolean[] {
  return a.map((v, i) => i > 0 && v < b[i] && a[i - 1] >= b[i - 1]);
}

export const clamp = (v: number, lo = -100, hi = 100) => (isNum(v) ? Math.min(hi, Math.max(lo, v)) : NaN);
