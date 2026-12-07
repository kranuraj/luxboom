// Anchored VWAP, Fixed range volume profile and Anchored volume profile, drawn as on TradingView.
// The sums run on the server (app/chart/actions.ts volumeToolFor); this file asks for them when a
// drawing's bars change and draws what comes back.
import { registerOverlay, type Chart, type KLineData } from "klinecharts";

export type VtKind = "vwap" | "profile";
export type VtBars = { open: number[]; high: number[]; low: number[]; close: number[]; volume: number[] };
export type VtVwap = { vwap: number[]; sd: number[] };
export type VtProfile = { low: number; step: number; up: number[]; down: number[]; poc: number; vaLow: number; vaHigh: number };

type Fetcher = (kind: VtKind, bars: VtBars) => Promise<VtVwap | VtProfile | null>;
let fetcher: Fetcher | null = null;
/** ChartApp hands over the server call (it knows whether this is the demo or a member). */
export function setVolumeToolFetcher(f: Fetcher) {
  fetcher = f;
}

const cache = new Map<string, VtVwap | VtProfile | null>();
const asked = new Set<string>();
const timers = new Map<string, number>();

/** The result for these bars, or null while it is on its way (it repaints the drawing when it comes). */
function resultFor(chart: Chart, overlayId: string, kind: VtKind, from: number, to: number): VtVwap | VtProfile | null {
  const data = chart.getDataList();
  const last = data[data.length - 1];
  const key = `${kind}|${from}|${to}|${data.length}|${data[0]?.timestamp}|${last?.timestamp}|${last?.close}|${last?.volume}`;
  if (cache.has(key)) return cache.get(key)!;
  if (!fetcher || asked.has(key)) return null;
  // Points being dragged change every frame: ask once the drawing has rested a moment.
  window.clearTimeout(timers.get(overlayId));
  timers.set(
    overlayId,
    window.setTimeout(() => {
      asked.add(key);
      const slice = data.slice(from, to + 1);
      const bars: VtBars = {
        open: slice.map((d) => d.open),
        high: slice.map((d) => d.high),
        low: slice.map((d) => d.low),
        close: slice.map((d) => d.close),
        volume: slice.map((d) => d.volume ?? 0),
      };
      fetcher!(kind, bars)
        .then((r) => {
          if (cache.size > 200) cache.clear();
          cache.set(key, r);
          chart.overrideOverlay({ id: overlayId });
        })
        .catch(() => asked.delete(key));
    }, 120),
  );
  return null;
}

type Pt = { x: number; y: number };
type PointLike = { dataIndex?: number; timestamp?: number };
type Axis = { convertToPixel(v: number): number; getParent?(): { getChart(): Chart } };

function indexOf(data: KLineData[], p: PointLike | undefined): number | null {
  if (!p) return null;
  if (Number.isInteger(p.dataIndex)) return Math.min(Math.max(p.dataIndex!, 0), data.length - 1);
  if (!Number.isFinite(p.timestamp)) return null;
  let lo = 0;
  let hi = data.length - 1;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (data[m].timestamp < p.timestamp!) lo = m + 1;
    else hi = m;
  }
  return lo;
}

const fig = (type: string, attrs: unknown, styles?: unknown, extra?: object) => ({ type, attrs, styles, ignoreEvent: true, ...extra });

// TradingView's defaults.
const VWAP_BLUE = "#2962ff";
const BAND = "#4caf50";
const UP = "rgba(21,146,230,0.30)";
const UP_VA = "rgba(21,146,230,0.70)";
const DOWN = "rgba(251,192,45,0.30)";
const DOWN_VA = "rgba(251,192,45,0.70)";
const POC = "#ff0000";
const RANGE_FILL = "rgba(41,98,255,0.06)";
const RANGE_EDGE = "rgba(41,98,255,0.45)";
/** The histogram takes this share of the range's width (TradingView's "Width" 30%). */
const WIDTH = 0.3;

let registered = false;
export function registerVolumeTools() {
  if (registered) return;
  registered = true;

  // Anchored VWAP: one click on a bar; the line (and the ±1 standard deviation band) runs to the latest bar.
  registerOverlay({
    name: "lbAvwap",
    totalStep: 2,
    needDefaultPointFigure: true,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ overlay, xAxis, yAxis }) => {
      const xa = xAxis as unknown as Axis | null;
      const ya = yAxis as unknown as Axis | null;
      const chart = xa?.getParent?.().getChart();
      if (!chart || !xa || !ya) return [];
      const data = chart.getDataList();
      const from = indexOf(data, overlay.points[0] as PointLike);
      if (from === null || !data.length) return [];
      const r = resultFor(chart, overlay.id, "vwap", from, data.length - 1) as VtVwap | null;
      if (!r) return [];
      const color = ((overlay.extendData as { style?: { color?: string } } | null)?.style?.color ?? VWAP_BLUE).slice(0, 7);
      const line: Pt[] = [];
      const up: Pt[] = [];
      const dn: Pt[] = [];
      for (let k = 0; k < r.vwap.length; k++) {
        const x = xa.convertToPixel(from + k);
        line.push({ x, y: ya.convertToPixel(r.vwap[k]) });
        up.push({ x, y: ya.convertToPixel(r.vwap[k] + r.sd[k]) });
        dn.push({ x, y: ya.convertToPixel(r.vwap[k] - r.sd[k]) });
      }
      return [
        fig("polygon", { coordinates: [...up, ...dn.reverse()] }, { style: "fill", color: "rgba(76,175,80,0.10)" }),
        fig("line", { coordinates: up }, { color: BAND, size: 1, style: "solid", dashedValue: [] }),
        fig("line", { coordinates: [...dn].reverse() }, { color: BAND, size: 1, style: "solid", dashedValue: [] }),
        fig("line", { coordinates: line }, { color, size: 2, style: "solid", dashedValue: [] }, { ignoreEvent: false }),
      ] as never;
    },
  });

  // Volume profiles: rows of volume by price, up (blue) and down (yellow) side by side from the left
  // edge, darker inside the value area, the POC as a red line across.
  const profileFigures = (chart: Chart, xa: Axis, ya: Axis, overlayId: string, from: number, to: number, box: boolean) => {
    const x0 = xa.convertToPixel(from);
    const x1 = xa.convertToPixel(to);
    const left = Math.min(x0, x1);
    const right = Math.max(x0, x1);
    const out: object[] = [];
    const r = resultFor(chart, overlayId, "profile", Math.min(from, to), Math.max(from, to)) as VtProfile | null;
    const data = chart.getDataList();
    if (box) {
      let hi = -Infinity;
      let lo = Infinity;
      for (let i = Math.min(from, to); i <= Math.max(from, to); i++) {
        hi = Math.max(hi, data[i]?.high ?? -Infinity);
        lo = Math.min(lo, data[i]?.low ?? Infinity);
      }
      if (Number.isFinite(hi) && Number.isFinite(lo)) {
        const top = ya.convertToPixel(hi);
        const bot = ya.convertToPixel(lo);
        out.push(fig("polygon", { coordinates: [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bot }, { x: left, y: bot }] }, { style: "fill", color: RANGE_FILL }, { ignoreEvent: false }));
        out.push(fig("line", { coordinates: [{ x: left, y: top }, { x: left, y: bot }] }, { color: RANGE_EDGE, size: 1, style: "solid", dashedValue: [] }));
        out.push(fig("line", { coordinates: [{ x: right, y: top }, { x: right, y: bot }] }, { color: RANGE_EDGE, size: 1, style: "solid", dashedValue: [] }));
      }
    }
    if (!r) return out;
    const width = Math.max(30, (right - left) * WIDTH);
    let most = 0;
    for (let k = 0; k < r.up.length; k++) most = Math.max(most, r.up[k] + r.down[k]);
    if (!most) return out;
    for (let k = 0; k < r.up.length; k++) {
      const yTop = ya.convertToPixel(r.low + (k + 1) * r.step);
      const yBot = ya.convertToPixel(r.low + k * r.step);
      const h = Math.max(1, Math.abs(yBot - yTop) - 1);
      const y = Math.min(yTop, yBot) + 0.5;
      const inVa = k >= r.vaLow && k <= r.vaHigh;
      const wu = (r.up[k] / most) * width;
      const wd = (r.down[k] / most) * width;
      if (wu > 0) out.push(fig("rect", { x: left, y, width: wu, height: h }, { style: "fill", color: inVa ? UP_VA : UP }, { ignoreEvent: false }));
      if (wd > 0) out.push(fig("rect", { x: left + wu, y, width: wd, height: h }, { style: "fill", color: inVa ? DOWN_VA : DOWN }, { ignoreEvent: false }));
    }
    const pocY = ya.convertToPixel(r.low + (r.poc + 0.5) * r.step);
    out.push(fig("line", { coordinates: [{ x: left, y: pocY }, { x: right, y: pocY }] }, { color: POC, size: 1, style: "solid", dashedValue: [] }));
    return out;
  };

  // Fixed range: two bars (click the start, then the end; or drag).
  registerOverlay({
    name: "lbFrvp",
    totalStep: 3,
    needDefaultPointFigure: true,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ overlay, xAxis, yAxis }) => {
      const xa = xAxis as unknown as Axis | null;
      const ya = yAxis as unknown as Axis | null;
      const chart = xa?.getParent?.().getChart();
      if (!chart || !xa || !ya || overlay.points.length < 2) return [];
      const data = chart.getDataList();
      const a = indexOf(data, overlay.points[0] as PointLike);
      const b = indexOf(data, overlay.points[1] as PointLike);
      if (a === null || b === null) return [];
      return profileFigures(chart, xa, ya, overlay.id, a, b, true) as never;
    },
  });

  // Anchored: one bar; the profile covers it to the latest bar.
  registerOverlay({
    name: "lbAvp",
    totalStep: 2,
    needDefaultPointFigure: true,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ overlay, xAxis, yAxis }) => {
      const xa = xAxis as unknown as Axis | null;
      const ya = yAxis as unknown as Axis | null;
      const chart = xa?.getParent?.().getChart();
      if (!chart || !xa || !ya) return [];
      const data = chart.getDataList();
      const a = indexOf(data, overlay.points[0] as PointLike);
      if (a === null || !data.length) return [];
      return profileFigures(chart, xa, ya, overlay.id, a, data.length - 1, false) as never;
    },
  });
}
