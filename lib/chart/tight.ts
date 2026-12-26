import "server-only";

// Tight pivots: a line above each short stretch where the price has gone quiet, and the tightness reading
// behind it. Worked out here; the browser only gets the finished lines and numbers. Everything is decided
// bar by bar, at the close, from what was known by then: later bars never change whether an area was tight.

export type TightParams = {
  /** Tight at or below this reading (0 the tightest, 100 the widest). */
  level: number;
  /** How many bars the reading compares with. */
  look: number;
  /** What ends a line: a close this many average daily ranges past it, or this many percent. */
  end: "adr" | "pct";
  adr: number;
  pct: number;
  /** Lines closer than this (percent) become one, at the higher price. */
  merge: number;
};
export const TIGHT_DEFAULTS: TightParams = { level: 15, look: 15, end: "adr", adr: 1, pct: 2, merge: 0.6 };

/** Keeps member-entered inputs in a sane range (they arrive from the browser). */
export function cleanTight(raw: Partial<TightParams> | null | undefined): TightParams {
  const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  const r = raw ?? {};
  const D = TIGHT_DEFAULTS;
  return {
    level: num(r.level, D.level, 1, 50),
    look: Math.round(num(r.look, D.look, 5, 100)),
    end: r.end === "pct" ? "pct" : "adr",
    adr: num(r.adr, D.adr, 0.1, 5),
    pct: num(r.pct, D.pct, 0.1, 50),
    merge: num(r.merge, D.merge, 0, 10),
  };
}

/** [first bar, last bar or -1 while it still counts, price] */
export type TightLine = [number, number, number];
export type Tight = { /** 0 to 100 per bar, null before there is enough history. */ r: (number | null)[]; lines: TightLine[] };

const AREA = 3; // bars in a tight area
const ADR_BARS = 20;
const KEPT = 60; // the latest lines sent to the chart

export function tight(c: { high: number[]; low: number[]; close: number[] }, p: TightParams = TIGHT_DEFAULTS): Tight {
  const { high: h, low: l, close: cl } = c;
  const n = cl.length;
  const span = (i: number, bars: number) => {
    let hi = -Infinity;
    let lo = Infinity;
    for (let k = i - bars + 1; k <= i; k++) {
      hi = Math.max(hi, h[k]);
      lo = Math.min(lo, l[k]);
    }
    return { hi, lo };
  };
  // The ground covered over the last two and three bars, against the price.
  const ground = cl.map((v, i) => {
    if (i < AREA - 1 || !(v > 0)) return NaN;
    const [a, b] = [span(i, 2), span(i, AREA)];
    return (a.hi - a.lo + b.hi - b.lo) / 2 / v;
  });
  // Where that stands between its own smallest and largest of the last `look` bars.
  const r = ground.map((v, i) => {
    if (i < AREA - 1 + p.look - 1) return null;
    let lo = Infinity;
    let hi = -Infinity;
    for (let k = i - p.look + 1; k <= i; k++) {
      lo = Math.min(lo, ground[k]);
      hi = Math.max(hi, ground[k]);
    }
    return hi > lo ? Math.round((1000 * (v - lo)) / (hi - lo)) / 10 : null; // null too when a bar is missing or nothing moved
  });

  type Open = { from: number; end: number; price: number; low: number };
  let all: Open[] = [];
  let open: Open[] = [];
  // The tight area we are in: its own line, "joined" when an older line close by stands for it, or none.
  let area: Open | "joined" | null = null;
  let sum = 0;
  const range = (i: number) => (l[i] > 0 ? h[i] / l[i] - 1 : 0);
  for (let i = 0; i < n; i++) {
    sum += range(i) - (i >= ADR_BARS ? range(i - ADR_BARS) : 0);
    const past = p.end === "pct" ? p.pct / 100 : (p.adr * sum) / Math.min(i + 1, ADR_BARS);
    // A line ends once the price has clearly left: up past it, or down under its area by as much.
    for (const a of open) {
      if (cl[i] > a.price * (1 + past) || cl[i] < a.low * (1 - past)) a.end = i;
    }
    open = open.filter((a) => a.end < 0);
    const now = r[i];
    if (now === null || now > p.level) {
      area = null;
      continue;
    }
    const { hi, lo } = span(i, AREA);
    let from = i;
    while (h[from] < hi) from--;
    const first = area === null;
    const own: Open | null = area === "joined" ? null : area;
    // The same area, quieter still: its line settles down onto it (by more
    // than the joining distance), never back up. One that ended stays ended.
    if (own && (own.end >= 0 || hi >= own.price * (1 - p.merge / 100))) continue;
    const near = open.find((a) => a !== own && Math.abs(hi / a.price - 1) * 100 <= p.merge);
    if (near) {
      if (first) {
        near.price = Math.max(near.price, hi);
        near.low = Math.min(near.low, lo);
      }
      if (own) {
        all = all.filter((a) => a !== own);
        open = open.filter((a) => a !== own);
      }
      area = "joined";
    } else if (own) {
      own.from = from;
      own.price = hi;
    } else {
      const line: Open = { from, end: -1, price: hi, low: lo };
      all.push(line);
      open.push(line);
      area = line;
    }
  }
  return { r, lines: all.slice(-KEPT).map((a) => [a.from, a.end, Number(a.price.toPrecision(7))]) };
}
