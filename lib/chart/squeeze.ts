import "server-only";

// TTM Squeeze (the "Beardy Squeeze Pro" script): Bollinger Bands against three Keltner Channels for
// the squeeze dots, and a linear-regression momentum histogram. Worked out here; the browser only
// gets the finished columns and colour codes.

export type SqueezeParams = { length: number; bb: number; kc1: number; kc2: number; kc3: number };
export const SQUEEZE_DEFAULTS: SqueezeParams = { length: 20, bb: 2, kc1: 1, kc2: 1.5, kc3: 2 };

/** Keeps member-entered inputs in a sane range (they arrive from the browser). */
export function cleanSqueeze(raw: Partial<SqueezeParams> | null | undefined): SqueezeParams {
  const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  const r = raw ?? {};
  return {
    length: Math.round(num(r.length, SQUEEZE_DEFAULTS.length, 2, 200)),
    bb: num(r.bb, SQUEEZE_DEFAULTS.bb, 0.1, 10),
    kc1: num(r.kc1, SQUEEZE_DEFAULTS.kc1, 0.1, 10),
    kc2: num(r.kc2, SQUEEZE_DEFAULTS.kc2, 0.1, 10),
    kc3: num(r.kc3, SQUEEZE_DEFAULTS.kc3, 0.1, 10),
  };
}

export type SqueezeOut = {
  /** The momentum histogram (NaN until there is enough history). */
  mom: number[];
  /** Column colour per bar: a (above 0, rising) b (above 0, falling) r (below 0, falling) y (below 0, rising). */
  col: string;
  /** Dot colour per bar: o (high compression) r (mid) k (low) g (no squeeze), - (not enough history). */
  dot: string;
};

export function squeeze(c: { high: number[]; low: number[]; close: number[] }, p: SqueezeParams = SQUEEZE_DEFAULTS): SqueezeOut {
  const n = c.close.length;
  const L = p.length;
  const sma = (src: number[], i: number) => {
    if (i < L - 1) return NaN;
    let s = 0;
    for (let k = i - L + 1; k <= i; k++) s += src[k];
    return s / L;
  };
  // True range: NaN on the first bar (no previous close), as in Pine.
  const tr = c.close.map((_, i) => (i === 0 ? NaN : Math.max(c.high[i] - c.low[i], Math.abs(c.high[i] - c.close[i - 1]), Math.abs(c.low[i] - c.close[i - 1]))));
  // close - avg(avg(highest high, lowest low), sma close): the series the regression runs on.
  const src = new Array<number>(n).fill(NaN);
  const mom = new Array<number>(n).fill(NaN);
  let dot = "";
  let col = "";
  for (let i = 0; i < n; i++) {
    const basis = sma(c.close, i);
    let d = "-";
    if (Number.isFinite(basis)) {
      let hh = -Infinity;
      let ll = Infinity;
      let v = 0;
      for (let k = i - L + 1; k <= i; k++) {
        hh = Math.max(hh, c.high[k]);
        ll = Math.min(ll, c.low[k]);
        v += (c.close[k] - basis) ** 2;
      }
      src[i] = c.close[i] - ((hh + ll) / 2 + basis) / 2;
      const dev = p.bb * Math.sqrt(v / L);
      const bbUp = basis + dev;
      const bbLo = basis - dev;
      const atr = sma(tr, i);
      if (Number.isFinite(atr)) {
        const inside = (m: number) => bbLo >= basis - atr * m || bbUp <= basis + atr * m;
        d = inside(p.kc1) ? "o" : inside(p.kc2) ? "r" : inside(p.kc3) ? "k" : "g";
      }
    }
    dot += d;
    // linreg(src, L, 0): the fitted value at the latest bar.
    if (i >= L - 1 && Number.isFinite(src[i - L + 1])) {
      let sx = 0;
      let sy = 0;
      let sxy = 0;
      let sxx = 0;
      for (let k = 0; k < L; k++) {
        const y = src[i - L + 1 + k];
        sx += k;
        sy += y;
        sxy += k * y;
        sxx += k * k;
      }
      const slope = (L * sxy - sx * sy) / (L * sxx - sx * sx || 1);
      const icpt = (sy - slope * sx) / L;
      mom[i] = icpt + slope * (L - 1);
    }
    const prev = i > 0 && Number.isFinite(mom[i - 1]) ? mom[i - 1] : 0;
    col += mom[i] > 0 ? (mom[i] > prev ? "a" : "b") : mom[i] < prev ? "r" : "y";
  }
  return { mom, col, dot };
}
