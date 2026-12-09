import type { Chart } from "klinecharts";

// TradingView's volume candles: the time axis itself is stretched, so each candle gets a slot as wide
// as its share of the volume on screen (busy days take more room, quiet days less) and candles never
// overlap. KLineCharts has a uniform time axis, so its index ⇄ pixel conversions are swapped for ones
// that share the same visible stretch out by volume. Scrolling and zooming keep working as before
// (they still move in whole bars); every panel, drawing and the crosshair follow the new positions.

/** A quiet day still gets this share of the busiest day's slot, so it never shrinks to nothing. */
const FLOOR = 0.15;
/** Days busier than that busy day get no wider, so one huge day doesn't take over. */
const CAP = 1;
/** Body width as a share of its slot (the rest is the gap between candles). */
export const EQV_BODY = 0.8;

type TimeScale = {
  _barSpace: number;
  _totalBarSpace: number;
  _lastBarRightSideDiffBarCount: number;
  _visibleRange: { from: number; to: number; realFrom: number; realTo: number };
  _chartStore: { getDataList(): { volume?: number }[] };
  dataIndexToCoordinate(i: number): number;
  coordinateToFloatIndex(x: number): number;
  __eqv?: Layout;
  __eqvOrig?: { toX(i: number): number; toIndex(x: number): number };
};
type Layout = { key: string; from: number; to: number; left: number; right: number; edges: Float64Array };

function scaleOf(chart: Chart): TimeScale | null {
  const store = (chart as unknown as { getChartStore?(): { getTimeScaleStore(): TimeScale } }).getChartStore?.();
  return store?.getTimeScaleStore() ?? null;
}

function layout(ts: TimeScale): Layout | null {
  const orig = ts.__eqvOrig!;
  const { realFrom: from, realTo: to } = ts._visibleRange;
  const data = ts._chartStore.getDataList();
  const n = Math.min(to, data.length) - from;
  if (n < 2) return null;
  const key = `${from}|${to}|${ts._barSpace}|${ts._totalBarSpace}|${ts._lastBarRightSideDiffBarCount}|${data.length}|${data[data.length - 1]?.volume}`;
  if (ts.__eqv?.key === key) return ts.__eqv;
  const half = ts._barSpace / 2;
  const left = orig.toX(from) - half;
  const right = orig.toX(from + n - 1) + half;
  // Measured against the busiest day of the whole history, not of the screen: otherwise every candle
  // changed width whenever a big day scrolled in or out at an edge (a twitch while pinching or panning).
  // A busy day (the 95th percentile), not the single biggest: one huge day used to squeeze every other
  // candle to the same thin width, so volume candles looked like plain candles.
  const vols = data.map((d) => d?.volume || 0).filter((v) => v > 0).sort((x, y) => x - y);
  const max = vols.length ? vols[Math.min(vols.length - 1, Math.floor(vols.length * 0.95))] : 0;
  const w = new Float64Array(n);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    w[i] = max > 0 ? Math.min(CAP, Math.max(FLOOR, (data[from + i]?.volume || 0) / max)) : 1;
    sum += w[i];
  }
  const edges = new Float64Array(n + 1);
  edges[0] = left;
  for (let i = 0; i < n; i++) edges[i + 1] = edges[i] + (w[i] / sum) * (right - left);
  ts.__eqv = { key, from, to: from + n, left, right, edges };
  return ts.__eqv;
}

/** Turns volume candles' stretched time axis on or off for this chart. */
export function setEquivolume(chart: Chart, on: boolean): void {
  const ts = scaleOf(chart);
  if (!ts) return;
  if (!on) {
    if (ts.__eqvOrig) {
      delete (ts as Partial<TimeScale>).dataIndexToCoordinate;
      delete (ts as Partial<TimeScale>).coordinateToFloatIndex;
      delete ts.__eqvOrig;
      delete ts.__eqv;
    }
    return;
  }
  if (ts.__eqvOrig) return;
  const proto = Object.getPrototypeOf(ts) as TimeScale;
  const orig = { toX: (i: number) => proto.dataIndexToCoordinate.call(ts, i), toIndex: (x: number) => proto.coordinateToFloatIndex.call(ts, x) };
  ts.__eqvOrig = orig;
  ts.dataIndexToCoordinate = (i: number) => {
    const l = layout(ts);
    if (!l || i < l.from || i >= l.to) return orig.toX(i);
    const k = i - l.from;
    return Math.floor((l.edges[k] + l.edges[k + 1]) / 2);
  };
  ts.coordinateToFloatIndex = (x: number) => {
    const l = layout(ts);
    if (!l || x < l.left || x >= l.right) return orig.toIndex(x);
    let lo = 0;
    let hi = l.edges.length - 2;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (l.edges[mid] <= x) lo = mid;
      else hi = mid - 1;
    }
    const span = l.edges[lo + 1] - l.edges[lo] || 1;
    return l.from + lo + (x - l.edges[lo]) / span;
  };
}

/** The slot width of candle `i` while volume candles are on (null when off or off screen). */
export function eqvSlot(chart: Chart, i: number): number | null {
  const ts = scaleOf(chart);
  const l = ts?.__eqvOrig ? layout(ts) : null;
  if (!l || i < l.from || i >= l.to) return null;
  return l.edges[i - l.from + 1] - l.edges[i - l.from];
}

/** The same, from inside an indicator's draw (which is handed the time axis, not the chart). */
export function eqvSlotOf(xAxis: unknown): (i: number) => number | null {
  const chart = (xAxis as { getParent?(): { getChart(): Chart } }).getParent?.().getChart();
  return chart ? (i) => eqvSlot(chart, i) : () => null;
}
