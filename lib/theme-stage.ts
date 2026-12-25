// The Themes page's stage: where each theme stands in its three views (components/ThemeStage.tsx).

export type Spot = { x: number; y: number; w: number; h: number };
export type Heat = -3 | -2 | -1 | 0 | 1 | 2 | 3;

const GAP = 4;
/** On phones, this many at each end of the grid until all are asked for. */
export const ENDS = 12;

/** How the grid is cut for `n` tiles: few gaps in the last row, tiles a little wider than tall. */
export function gridFor(n: number, w: number, phone: boolean) {
  if (phone) {
    const cols = w < 330 ? 3 : 4;
    return { cols, rows: Math.ceil(n / cols), h: 64 };
  }
  let best = { cols: 1, rows: n, h: 68, cost: Infinity };
  for (let cols = 4; cols <= 16; cols++) {
    const rows = Math.ceil(n / cols);
    const wide = (w - GAP * (cols - 1)) / cols;
    if (wide < 88 && cols > 4) break;
    const h = Math.max(68, Math.min(108, (430 - GAP * (rows - 1)) / rows));
    const cost = ((cols * rows - n) / n) * 2 + Math.abs(Math.log(wide / h / 1.6));
    if (cost < best.cost) best = { cols, rows, h, cost };
  }
  return { cols: best.cols, rows: best.rows, h: Math.round(best.h) };
}

/** The tile for each place in the grid, and how tall it all is. */
export function gridSpots(n: number, w: number, phone: boolean): { spots: Spot[]; height: number } {
  const { cols, rows, h } = gridFor(n, w, phone);
  const wide = (w - GAP * (cols - 1)) / cols;
  const spots = Array.from({ length: n }, (_, i) => ({ x: (i % cols) * (wide + GAP), y: Math.floor(i / cols) * (h + GAP), w: wide, h }));
  return { spots, height: rows * (h + GAP) - GAP };
}

/** Best first; themes without a figure last. */
export function byMove<T extends { id: number }>(themes: T[], move: (t: T) => number | null | undefined): T[] {
  return [...themes].sort((a, b) => (move(b) ?? -Infinity) - (move(a) ?? -Infinity) || a.id - b.id);
}

/** What counts as a big move among these: nearly the largest, so one runaway doesn't pale the rest. */
export function bigMove(values: (number | null | undefined)[]): number {
  const v = values.filter((x): x is number => x != null && Number.isFinite(x)).map(Math.abs).sort((a, b) => a - b);
  return Math.max(0.01, v[Math.floor((v.length - 1) * 0.85)] ?? 0);
}

export function heatOf(v: number | null | undefined, big: number): Heat {
  if (v == null || !Number.isFinite(v)) return 0;
  const share = Math.abs(v) / big;
  const step = share < 0.08 ? 0 : share < 0.4 ? 1 : share < 0.8 ? 2 : 3;
  return (v < 0 ? -step || 0 : step) as Heat;
}

/** Heights for labels that would overlap: in order, at least `gap` apart, inside `low`..`high`. */
export function apart(at: number[], gap: number, low: number, high: number): number[] {
  const order = at.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  let from = low;
  for (const o of order) from = (o.y = Math.max(o.y, from)) + gap;
  let to = high;
  for (const o of [...order].reverse()) to = (o.y = Math.min(o.y, to)) - gap;
  const out = [...at];
  for (const o of order) out[o.i] = o.y;
  return out;
}

/** A smooth path that never swings past its own points (monotone cubic). */
export function curve(p: { x: number; y: number }[]): string {
  if (!p.length) return "";
  const f = (v: number) => v.toFixed(1);
  let d = `M${f(p[0].x)},${f(p[0].y)}`;
  if (p.length < 2) return d;
  const slope = p.slice(1).map((q, i) => (q.y - p[i].y) / (q.x - p[i].x || 1));
  const m = p.map((_, i) => {
    if (i === 0) return slope[0];
    if (i === p.length - 1) return slope[i - 1];
    const [a, b] = [slope[i - 1], slope[i]];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  for (let i = 1; i < p.length; i++) {
    const third = (p[i].x - p[i - 1].x) / 3;
    d += `C${f(p[i - 1].x + third)},${f(p[i - 1].y + m[i - 1] * third)} ${f(p[i].x - third)},${f(p[i].y - m[i] * third)} ${f(p[i].x)},${f(p[i].y)}`;
  }
  return d;
}
