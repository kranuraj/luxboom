// Drawing tools: KLineCharts' own overlays, KLineCharts Pro's extra ones (rectangle, arrow, Fibonacci
// extension, triangle, circle) and a text label of our own.
import { getFigureClass, getOverlayClass, getSupportedOverlays, registerFigure, registerOverlay, type OverlayCreate, type OverlayTemplate } from "klinecharts";
import { MIN_WRAP, registerWords, textBox, textFigure, WORDS, wordsFigure, type Align, type VAlign } from "./words";
import { channelFigures, channelHandles } from "./channel";
import { TV_FONT } from "./palette";
import { registerVolumeTools } from "./volumeTools";

export type ToolId =
  | "segment"
  | "rayLine"
  | "horizontalStraightLine"
  | "horizontalRayLine"
  | "priceLine"
  | "verticalStraightLine"
  | "parallelStraightLine"
  | "priceChannelLine"
  | "fibonacciLine"
  | "fibonacciExtension"
  | "rect"
  | "circle"
  | "triangle"
  | "arrow"
  | "lbText"
  | "lbPath"
  | "lbCurve"
  | "lbRange"
  | "lbMove"
  | "lbBrush"
  | "lbEmoji"
  | "lbDateRange"
  | "lbAvwap"
  | "lbFrvp"
  | "lbAvp";

export interface Tool {
  id: ToolId;
  label: string;
  /** The key that picks it (computers). */
  key?: string;
  /** Needs KLineCharts Pro's overlays (loaded after the chart). */
  pro?: boolean;
}

/** The sidebar, in TradingView's order (members can drag them into their own order). */
export const MAIN_TOOLS: Tool[] = [
  { id: "segment", label: "Trend line", key: "L" },
  { id: "horizontalStraightLine", label: "Horizontal line", key: "H" },
  { id: "rect", label: "Rectangle", key: "R", pro: true },
  { id: "circle", label: "Circle", key: "O", pro: true },
  { id: "lbPath", label: "Path" },
  { id: "lbText", label: "Text" },
  { id: "arrow", label: "Arrow", pro: true },
  { id: "lbCurve", label: "Curve" },
  { id: "horizontalRayLine", label: "Horizontal ray" },
  { id: "lbRange", label: "Price range" },
  { id: "lbDateRange", label: "Date and price range" },
  { id: "lbMove", label: "Price move" },
  { id: "lbBrush", label: "Brush", key: "B" },
  { id: "lbEmoji", label: "Emoji" },
  { id: "parallelStraightLine", label: "Parallel channel" },
  { id: "fibonacciLine", label: "Fib retracement" },
  { id: "lbAvwap", label: "Anchored VWAP" },
  { id: "lbFrvp", label: "Fixed range volume profile" },
  { id: "lbAvp", label: "Anchored volume profile" },
];

/** No longer offered, but drawings made with them earlier still show. */
const RETIRED_TOOLS: Tool[] = [
  { id: "rayLine", label: "Ray" },
  { id: "priceLine", label: "Price line" },
  { id: "verticalStraightLine", label: "Vertical line" },
  { id: "priceChannelLine", label: "Price channel" },
  { id: "fibonacciExtension", label: "Fib extension", pro: true },
  { id: "triangle", label: "Triangle", pro: true },
];

/** Drawn by pressing and dragging (as on TradingView); clicking point by point still works. */
export const DRAG_TOOLS = new Set<ToolId>(["segment", "rect", "circle", "arrow", "lbRange", "lbMove", "rayLine", "fibonacciLine", "lbBrush", "lbFrvp", "lbDateRange"]);

export const ALL_TOOLS = [...MAIN_TOOLS, ...RETIRED_TOOLS];

let textRegistered = false;

type Pt = { x: number; y: number };

// ── Each drawing's look (TradingView's floating toolbar): line colour, thickness and style; shapes add
//    an outline and a fill that can each be turned off; text and emoji have a size. ──
export type Dash = "solid" | "dashed" | "dotted";
export interface DrawStyle {
  color: string;
  width: number;
  dash: Dash;
  /** Shapes, text: the fill (text: its background). */
  fill?: string;
  fillOn?: boolean;
  /** Shapes: the outline. */
  lineOn?: boolean;
  /** Text and emoji. */
  size?: number;
  /** Text: 300 small, 400 regular (default), 600 semi-bold, 700 bold. */
  weight?: number;
  italic?: boolean;
  /** Text: a border round it. */
  border?: string;
  borderOn?: boolean;
  /** Text: how its lines line up, and the width they break at. Words on a drawing: where they sit. */
  align?: Align;
  wrap?: number;
  valign?: VAlign;
  /** Words on a drawing (its line's colour when not set). */
  textColor?: string;
  /** Horizontal lines: the price on the scale (shown unless turned off). */
  tag?: boolean;
  /** Parallel channel: its middle line (shown unless turned off), lines at a quarter and three quarters, one
   *  more channel's width above and below, and either end run to the chart's edge. */
  mid?: boolean;
  quarters?: boolean;
  outer?: boolean;
  extL?: boolean;
  extR?: boolean;
}

/** Shapes with an outline and a fill. */
export const SHAPES = new Set<ToolId>(["rect", "circle", "triangle"]);
export const SIZED = new Set<ToolId>(["lbText", "lbEmoji"]);

export function defaultStyle(tool: ToolId): DrawStyle {
  if (SHAPES.has(tool)) return { color: "#2962ff", width: 1, dash: "solid", fill: "#2962ff33", fillOn: true, lineOn: true };
  if (tool === "lbText") return { color: "#2962ff", width: 1, dash: "solid", fill: "#2962ff33", fillOn: false, size: 14 };
  if (tool === "lbEmoji") return { color: "#000000", width: 1, dash: "solid", size: 28 };
  if (tool === "lbBrush") return { color: "#2962ff", width: 2, dash: "solid" };
  return { color: "#2962ff", width: 2, dash: "solid" };
}

const CLEAR = "rgba(0,0,0,0)";
const dashOf = (s: DrawStyle, w: number) => (s.dash === "dotted" ? [w, w * 2] : s.dash === "dashed" ? [w * 4, w * 3] : []);

/** KLineCharts overlay styles for a drawing's look. */
export function overlayStyles(tool: ToolId, s: DrawStyle): OverlayCreate["styles"] {
  const lineStyle = s.dash === "solid" ? "solid" : "dashed";
  const dashedValue = dashOf(s, s.width);
  const shape = {
    style: "stroke_fill",
    color: s.fillOn === false ? CLEAR : (s.fill ?? CLEAR),
    borderColor: s.lineOn === false ? CLEAR : s.color,
    borderSize: s.lineOn === false ? 0 : s.width,
    borderStyle: lineStyle,
    borderDashedValue: dashedValue,
  };
  return {
    line: { color: s.color, size: s.width, style: lineStyle, dashedValue, smooth: tool === "lbBrush" },
    polygon: shape,
    circle: shape,
    rect: { ...shape, borderRadius: 0 },
    text: {
      color: s.color,
      size: s.size ?? 14,
      weight: s.weight ?? 400,
      // The same font as the text editor, so double-clicking to edit doesn't shift the words.
      family: TV_FONT,
      backgroundColor: CLEAR,
      borderSize: 0,
      borderColor: CLEAR,
    },
  } as unknown as OverlayCreate["styles"];
}

const COLOR = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;
export function cleanStyle(raw: unknown): DrawStyle | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const o = raw as DrawStyle;
  if (typeof o.color !== "string" || !COLOR.test(o.color)) return undefined;
  if (!Number.isFinite(o.width) || o.width < 1 || o.width > 4) return undefined;
  if (o.dash !== "solid" && o.dash !== "dashed" && o.dash !== "dotted") return undefined;
  const out: DrawStyle = { color: o.color, width: Math.round(o.width), dash: o.dash };
  if (typeof o.fill === "string" && COLOR.test(o.fill)) out.fill = o.fill;
  if (typeof o.fillOn === "boolean") out.fillOn = o.fillOn;
  if (typeof o.lineOn === "boolean") out.lineOn = o.lineOn;
  if (Number.isFinite(o.size) && o.size! >= 8 && o.size! <= 160) out.size = Math.round(o.size!);
  if (o.weight === 300 || o.weight === 400 || o.weight === 600 || o.weight === 700) out.weight = o.weight;
  if (o.italic === true) out.italic = true;
  if (typeof o.border === "string" && COLOR.test(o.border)) out.border = o.border;
  if (o.borderOn === true) out.borderOn = true;
  if (o.align === "left" || o.align === "center" || o.align === "right") out.align = o.align;
  if (o.valign === "top" || o.valign === "middle" || o.valign === "bottom") out.valign = o.valign;
  if (Number.isFinite(o.wrap) && o.wrap! >= MIN_WRAP && o.wrap! <= 2000) out.wrap = Math.round(o.wrap!);
  if (typeof o.textColor === "string" && COLOR.test(o.textColor)) out.textColor = o.textColor;
  if (o.tag === false) out.tag = false;
  if (o.mid === false) out.mid = false;
  for (const k of ["quarters", "outer", "extL", "extR"] as const) if (o[k] === true) out[k] = true;
  return out;
}

type Ext = { text?: string; emoji?: string; style?: DrawStyle; path?: number[]; editing?: boolean; fx?: number; fxs?: number[]; handles?: boolean };
const extOf = (o: { extendData: unknown }) => (o.extendData ?? {}) as Ext;

/** A text label at one point; its words live in extendData.text. */
/** How close (px) a click must come to a drawn line to pick it: KLineCharts allows 2, TradingView about 6. */
const HIT = 6;
let wideLines = false;
/** Lines (trend lines, brush strokes, rays…) pick up a click within HIT px, not only right on them. */
function widenLineHits() {
  if (wideLines) return;
  const Line = getFigureClass("line");
  if (!Line) return;
  wideLines = true;
  type Attrs = { coordinates: Pt[] };
  const near = (c: Pt, a: Pt, b: Pt) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.y - a.y) * dy) / l2)) : 0;
    return Math.hypot(c.x - (a.x + t * dx), c.y - (a.y + t * dy)) <= HIT;
  };
  registerFigure({
    name: "line",
    checkEventOn: (c: Pt, attrs: Attrs | Attrs[]) =>
      ([] as Attrs[]).concat(attrs).some(({ coordinates: p }) => p.some((pt, k) => k > 0 && near(c, p[k - 1], pt))),
    draw: (ctx: CanvasRenderingContext2D, attrs: unknown, styles: unknown) =>
      new (Line as unknown as new (f: { attrs: unknown; styles: unknown }) => { draw(c: CanvasRenderingContext2D): void })({ attrs, styles }).draw(ctx),
  } as never);
}

/** Phones and tablets: a finger is far less exact than a mouse, so the small round handles at a
 *  drawing's points (KLineCharts' circles up to 10 px) answer to a touch up to 22 px away. The
 *  handles look the same; only the invisible area around them grows. Big circles are unchanged. */
let wideHandles = false;
function widenHandleHits() {
  if (wideHandles || typeof window === "undefined") return;
  const Circle = getFigureClass("circle");
  if (!Circle) return;
  wideHandles = true;
  type Attrs = { x: number; y: number; r: number };
  const coarse = () => window.matchMedia("(pointer: coarse)").matches;
  registerFigure({
    name: "circle",
    checkEventOn: (c: Pt, attrs: Attrs | Attrs[]) =>
      ([] as Attrs[]).concat(attrs).some(({ x, y, r }) => Math.hypot(c.x - x, c.y - y) <= (r <= 10 && coarse() ? 22 : r)),
    draw: (ctx: CanvasRenderingContext2D, attrs: unknown, styles: unknown) =>
      new (Circle as unknown as new (f: { attrs: unknown; styles: unknown }) => { draw(c: CanvasRenderingContext2D): void })({ attrs, styles }).draw(ctx),
  } as never);
}

export function registerTextOverlay() {
  registerWords();
  widenLineHits();
  widenHandleHits();
  if (textRegistered) return;
  textRegistered = true;
  registerVolumeTools();
  registerOverlay({
    name: "lbText",
    totalStep: 2,
    needDefaultPointFigure: false,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ coordinates, overlay, barSpace }) => {
      const ext = extOf(overlay);
      const x0 = coordinates[0].x + (ext.fx ?? 0) * barSpace.bar;
      // While it's being typed, the editor on top shows the words instead.
      if (ext.editing) return [];
      // Selected (or being moved): TradingView's thin blue box around the words, with a round handle on
      // its right edge that sets how wide the lines may run. Hovered: the same box in a lighter blue.
      const { handles, hover } = ext as { handles?: boolean; hover?: boolean };
      const st = ext.style ?? defaultStyle("lbText");
      const at = { x: x0, y: coordinates[0].y };
      const words = String(ext.text || "Text");
      const figures: object[] = [textFigure(at, words, st, handles ? "#2962ff" : hover ? "rgba(41,98,255,0.4)" : undefined)];
      if (handles && ext.text) figures.push(handleFigure(textHandle(at, words, st)));
      return figures as never;
    },
  });

  // Path: a line through any number of points; double-click (or double-tap) ends it.
  registerOverlay({
    name: "lbPath",
    totalStep: 40,
    needDefaultPointFigure: true,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ coordinates }) => (coordinates.length > 1 ? [{ type: "line", attrs: { coordinates } }] : []),
  });

  // Parallel channel: the first line's two ends, then the second line's distance. It stops where it was drawn
  // (KLineCharts' own runs on for ever); when selected, six handles, which ChartApp drags.
  registerOverlay({
    name: "parallelStraightLine",
    totalStep: 4,
    needDefaultPointFigure: false,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ coordinates, overlay, bounding }) => {
      if (!coordinates[0]) return [];
      const ext = extOf(overlay);
      const figures = coordinates[1] ? channelFigures(coordinates, ext.style ?? defaultStyle("parallelStraightLine"), bounding.width) : [];
      const drawing = overlay.currentStep !== -1;
      if (drawing) figures.push(...coordinates.slice(0, 2).map(handleFigure));
      else if (ext.handles && coordinates[2]) figures.push(...channelHandles(coordinates).map(handleFigure));
      return figures as never;
    },
  });

  // Curve: start, end, then a third point the curve bends through.
  registerOverlay({
    name: "lbCurve",
    totalStep: 4,
    needDefaultPointFigure: true,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ coordinates }) => {
      if (coordinates.length < 2) return [];
      const [a, b, m] = coordinates as Pt[];
      if (!m) return [{ type: "line", attrs: { coordinates: [a, b] } }];
      // Quadratic curve passing through m at its middle.
      const c = { x: 2 * m.x - (a.x + b.x) / 2, y: 2 * m.y - (a.y + b.y) / 2 };
      const pts: Pt[] = [];
      for (let k = 0; k <= 40; k++) {
        const t = k / 40;
        pts.push({ x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * c.x + t ** 2 * b.x, y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * c.y + t ** 2 * b.y });
      }
      return [{ type: "line", attrs: { coordinates: pts } }];
    },
  });

  // Price range: the move between two prices, in points and percent.
  registerOverlay({
    name: "lbRange",
    totalStep: 3,
    needDefaultPointFigure: true,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ coordinates, overlay, precision }) => {
      if (coordinates.length < 2) return [];
      const [a, b] = coordinates as Pt[];
      const v0 = Number(overlay.points[0]?.value);
      const v1 = Number(overlay.points[1]?.value);
      const diff = v1 - v0;
      const pct = v0 ? (diff / v0) * 100 : 0;
      const up = diff >= 0;
      // The member's colour (the style bar), else TradingView's blue.
      const full = extOf(overlay).style?.color ?? "#2962ff";
      // The colour's opacity (the picker's slider) applies to the whole tool: lines, arrow and the
      // light fill behind them (12% of it).
      const alpha = full.length === 9 ? parseInt(full.slice(7), 16) / 255 : 1;
      const color = full.slice(0, 7) + (alpha < 1 ? full.slice(7) : "");
      const fill = full.slice(0, 7) + Math.round(alpha * 0x1f).toString(16).padStart(2, "0");
      const x = (a.x + b.x) / 2;
      const label = `${up ? "+" : "−"}${Math.abs(diff).toFixed(precision.price)} (${up ? "+" : "−"}${Math.abs(pct).toFixed(2)}%)`;
      return [
        {
          type: "polygon",
          attrs: { coordinates: [{ x: a.x, y: a.y }, { x: b.x, y: a.y }, { x: b.x, y: b.y }, { x: a.x, y: b.y }] },
          styles: { style: "fill", color: fill, borderSize: 0 },
          ignoreEvent: false,
        },
        { type: "line", attrs: { coordinates: [{ x, y: a.y }, { x, y: b.y }] }, styles: { color, dashedValue: [], style: "solid" } },
        { type: "line", attrs: { coordinates: [{ x: x - 5, y: b.y + (up ? 6 : -6) }, { x, y: b.y }, { x: x + 5, y: b.y + (up ? 6 : -6) }] }, styles: { color, style: "solid", dashedValue: [] } },
        {
          type: "text",
          ignoreEvent: true,
          attrs: { x, y: up ? Math.min(a.y, b.y) - 6 : Math.max(a.y, b.y) + 6, text: label, align: "center", baseline: up ? "bottom" : "top" },
          styles: { color: "#ffffff", backgroundColor: color, size: 12, paddingLeft: 6, paddingRight: 6, paddingTop: 3, paddingBottom: 3, borderRadius: 3 },
        },
      ];
    },
  });

  // Price move: from one candle to another, an L (straight up or down from the first, then across to the
  // second) with the change and percent written along the top.
  registerOverlay({
    name: "lbMove",
    totalStep: 3,
    needDefaultPointFigure: true,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ coordinates, overlay, precision }) => {
      if (coordinates.length < 2) return [];
      const [a, b] = coordinates as Pt[];
      const v0 = Number(overlay.points[0]?.value);
      const v1 = Number(overlay.points[1]?.value);
      const diff = v1 - v0;
      const pct = v0 ? (diff / v0) * 100 : 0;
      const up = diff >= 0;
      const full = extOf(overlay).style?.color ?? "#2962ff";
      const color = full.slice(0, 7) + (full.length === 9 && full.slice(7).toLowerCase() !== "ff" ? full.slice(7) : "");
      const width = extOf(overlay).style?.width ?? 2;
      const corner = { x: a.x, y: b.y };
      const label = `${up ? "+" : "−"}${Math.abs(diff).toFixed(precision.price)} (${up ? "+" : "−"}${Math.abs(pct).toFixed(2)}%)`;
      return [
        { type: "line", attrs: { coordinates: [{ x: a.x, y: a.y }, corner, { x: b.x, y: b.y }] }, styles: { color, size: width, style: "solid", dashedValue: [] }, ignoreEvent: false },
        {
          type: "text",
          ignoreEvent: true,
          // Above the line for a rise, under it for a fall (on the side away from the vertical leg).
          attrs: { x: (a.x + b.x) / 2, y: up ? b.y - 6 : b.y + 6, text: label, align: "center", baseline: up ? "bottom" : "top" },
          styles: { color, backgroundColor: "transparent", size: 13, weight: 600, paddingLeft: 0, paddingRight: 0, paddingTop: 0, paddingBottom: 0 },
        },
      ];
    },
  });

  // Date and price range (TradingView): a box with arrows across (time) and up / down (price), and a
  // label under it: the price change and %, the number of bars and the time they span, and the volume.
  registerOverlay({
    name: "lbDateRange",
    totalStep: 3,
    needDefaultPointFigure: true,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ coordinates, overlay, precision, xAxis }) => {
      if (coordinates.length < 2) return [];
      const [a, b] = coordinates as Pt[];
      const p0 = overlay.points[0] as { value?: number; timestamp?: number; dataIndex?: number };
      const p1 = overlay.points[1] as { value?: number; timestamp?: number; dataIndex?: number };
      const v0 = Number(p0?.value);
      const v1 = Number(p1?.value);
      const diff = v1 - v0;
      const pct = v0 ? (diff / v0) * 100 : 0;
      const full = extOf(overlay).style?.color ?? "#2962ff";
      // The colour's opacity (the picker's slider) applies to the whole tool: lines, arrow and the
      // light fill behind them (12% of it).
      const alpha = full.length === 9 ? parseInt(full.slice(7), 16) / 255 : 1;
      const color = full.slice(0, 7) + (alpha < 1 ? full.slice(7) : "");
      const fill = full.slice(0, 7) + Math.round(alpha * 0x1f).toString(16).padStart(2, "0");
      // Time span and volume from the chart's candles.
      const chart = (xAxis as unknown as { getParent?(): { getChart(): { getDataList(): { timestamp: number; volume?: number }[] } } } | null)?.getParent?.().getChart();
      const data = chart?.getDataList() ?? [];
      const idx = (p: { timestamp?: number; dataIndex?: number }) =>
        Number.isInteger(p?.dataIndex) ? p.dataIndex! : Number.isFinite(p?.timestamp) ? data.findIndex((d) => d.timestamp >= p.timestamp!) : NaN;
      const i0 = idx(p0);
      const i1 = idx(p1);
      const bars = Number.isFinite(i0) && Number.isFinite(i1) && i0 >= 0 && i1 >= 0 ? i1 - i0 : 0;
      let vol = 0;
      if (Number.isFinite(i0) && Number.isFinite(i1)) for (let i = Math.max(0, Math.min(i0, i1)); i <= Math.min(data.length - 1, Math.max(i0, i1)); i++) vol += data[i]?.volume ?? 0;
      const ms = Math.abs(Number(p1?.timestamp) - Number(p0?.timestamp));
      const span = !Number.isFinite(ms) ? "" : ms >= 86_400_000 ? `${Math.round(ms / 86_400_000)}d` : ms >= 3_600_000 ? `${Math.round(ms / 3_600_000)}h` : `${Math.round(ms / 60_000)}m`;
      const short = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(2)}K` : `${Math.round(n)}`);
      const sign = (n: number) => (n >= 0 ? "+" : "−");
      const left = Math.min(a.x, b.x);
      const right = Math.max(a.x, b.x);
      const top = Math.min(a.y, b.y);
      const bottom = Math.max(a.y, b.y);
      const xm = (a.x + b.x) / 2;
      const ym = (a.y + b.y) / 2;
      const solid = { color, style: "solid", dashedValue: [] };
      const head = 5;
      const dx = b.x >= a.x ? -1 : 1;
      const dy = b.y >= a.y ? -1 : 1;
      const lines = [
        `${sign(diff)}${Math.abs(diff).toFixed(precision.price)} (${sign(pct)}${Math.abs(pct).toFixed(2)}%)`,
        `${Math.abs(bars)} bars${span ? `, ${span}` : ""}`,
        `Vol ${short(vol)}`,
      ];
      return [
        { type: "polygon", attrs: { coordinates: [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }] }, styles: { style: "fill", color: `${color}1f`, borderSize: 0 }, ignoreEvent: false },
        // Time arrow (across) and price arrow (up / down), each pointing to the second point.
        { type: "line", attrs: { coordinates: [{ x: a.x, y: ym }, { x: b.x, y: ym }] }, styles: solid },
        { type: "line", attrs: { coordinates: [{ x: b.x + dx * head, y: ym - head }, { x: b.x, y: ym }, { x: b.x + dx * head, y: ym + head }] }, styles: solid },
        { type: "line", attrs: { coordinates: [{ x: xm, y: a.y }, { x: xm, y: b.y }] }, styles: solid },
        { type: "line", attrs: { coordinates: [{ x: xm - head, y: b.y + dy * head }, { x: xm, y: b.y }, { x: xm + head, y: b.y + dy * head }] }, styles: solid },
        // One label box (sized to its longest line), the three lines on it.
        {
          type: "rect",
          ignoreEvent: true,
          attrs: { x: xm - (Math.max(...lines.map((l) => l.length)) * 6.6 + 16) / 2, y: bottom + 8, width: Math.max(...lines.map((l) => l.length)) * 6.6 + 16, height: lines.length * 17 + 8 },
          styles: { style: "fill", color, borderRadius: 4 },
        },
        ...lines.map((text, k) => ({
          type: "text",
          ignoreEvent: true,
          attrs: { x: xm, y: bottom + 12 + k * 17, text, align: "center", baseline: "top" },
          styles: { color: "#ffffff", backgroundColor: "rgba(0,0,0,0)", size: 12, paddingLeft: 0, paddingRight: 0, paddingTop: 0, paddingBottom: 0 },
        })),
      ];
    },
  });

  // Brush: a freehand pen line. Its one point anchors the stroke; the stroke itself is kept as
  // (bars from the anchor, price) pairs in extendData.path, with fractions of a bar, so it never snaps
  // to candles, and it's drawn as a smooth curve.
  registerOverlay({
    name: "lbBrush",
    totalStep: 2,
    needDefaultPointFigure: false,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ coordinates, overlay, barSpace, yAxis }) => {
      const path = extOf(overlay).path;
      // Brush lines saved before strokes kept their path: their points are the line.
      if (!path && coordinates.length > 1) return [{ type: "line", attrs: { coordinates: smoothPath(coordinates) } }];
      if (!path || path.length < 4 || !yAxis || !coordinates[0]) return [];
      const x0 = coordinates[0].x;
      const pts: Pt[] = [];
      for (let k = 0; k + 1 < path.length; k += 2) pts.push({ x: x0 + path[k] * barSpace.bar, y: yAxis.convertToPixel(path[k + 1]) });
      const figures: object[] = [{ type: "line", attrs: { coordinates: smoothPath(pts) }, styles: { smooth: false } }];
      // Selected: a box around the stroke with 8 round handles; dragging one stretches the stroke.
      if (extOf(overlay).handles) {
        const [a, b] = bboxOf(pts);
        figures.push(...boxFigures(a, b, rectHandles(a, b)));
      }
      return figures as never;
    },
  });

  // Horizontal ray: always runs right from its point (KLineCharts' own points either way).
  registerOverlay({
    name: "horizontalRayLine",
    totalStep: 2,
    needDefaultPointFigure: true,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ coordinates, bounding }) =>
      coordinates[0] ? [{ type: "line", attrs: { coordinates: [coordinates[0], { x: bounding.width, y: coordinates[0].y }] } }] : [],
    createYAxisFigures: priceTag,
  });

  // Horizontal line: across the whole chart.
  registerOverlay({
    name: "horizontalStraightLine",
    totalStep: 2,
    needDefaultPointFigure: true,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ coordinates, bounding }) =>
      coordinates[0] ? [{ type: "line", attrs: { coordinates: [{ x: 0, y: coordinates[0].y }, { x: bounding.width, y: coordinates[0].y }] } }] : [],
    createYAxisFigures: priceTag,
  });

  // Earnings (and splits / bonuses): TradingView's small boxed "E" at the bottom of the price panel on each results day; the
  // next expected one as a pink "≈E". Not a drawing: never saved, can't be picked or moved.
  registerOverlay({
    name: "lbEarnings",
    totalStep: 2,
    lock: true,
    needDefaultPointFigure: false,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ coordinates, overlay, bounding }) => {
      if (!coordinates[0]) return [];
      const ext = (overlay.extendData ?? {}) as { next?: boolean; text?: string; lift?: number };
      // Colours and box come from the overlay's text style (ChartApp sets them). Splits and bonuses use the
      // same box with their own text ("S 2:1"), a row above the E markers.
      return [
        {
          type: "text",
          ignoreEvent: true,
          attrs: { x: coordinates[0].x, y: bounding.height - 6 - (ext.lift ?? 0), text: ext.text ?? (ext.next ? "≈E" : "E"), align: "center", baseline: "bottom" },
        },
      ] as never;
    },
  });

  // Emoji: one character at a point, from the picker (extendData.emoji).
  registerOverlay({
    name: "lbEmoji",
    totalStep: 2,
    needDefaultPointFigure: false,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ coordinates, overlay, barSpace }) => {
      const ext = extOf(overlay);
      const cx = coordinates[0].x + (ext.fx ?? 0) * barSpace.bar;
      const figures: object[] = [
        {
          type: "text",
          attrs: { x: cx, y: coordinates[0].y, text: String(ext.emoji ?? "🙂"), align: "center", baseline: "middle" },
          styles: { color: "#000000", paddingLeft: 0, paddingRight: 0, paddingTop: 0, paddingBottom: 0 },
        },
      ];
      // Selected: TradingView's box with a round handle at each corner; dragging one resizes it.
      if ((ext as { handles?: boolean }).handles) {
        const c = emojiCorners({ x: cx, y: coordinates[0].y }, ext.style?.size ?? 28);
        figures.push({
          type: "rect",
          ignoreEvent: true,
          attrs: { x: c[0].x, y: c[0].y, width: c[3].x - c[0].x, height: c[3].y - c[0].y },
          styles: { style: "stroke", borderColor: "#2962ff", borderSize: 1, color: "rgba(0,0,0,0)" },
        });
        for (const p of c) figures.push({ type: "circle", ignoreEvent: true, attrs: { x: p.x, y: p.y, r: 4.5 }, styles: { style: "stroke_fill", color: "#ffffff", borderColor: "#2962ff", borderSize: 1.5 } });
      }
      return figures as never;
    },
  });
}

/** A pen stroke through the points: Chaikin-style corner cutting, then midpoint quadratic curves,
 *  flattened into short segments so it reads like ink, not a polyline. */
export function smoothPath(raw: Pt[]): Pt[] {
  if (raw.length < 3) return raw;
  // Drop hand jitter: points under 2 px apart, then two gentle averaging passes (ends stay put).
  let pts: Pt[] = [raw[0]];
  for (const p of raw.slice(1)) {
    const q = pts[pts.length - 1];
    if (Math.hypot(p.x - q.x, p.y - q.y) >= 2) pts.push(p);
  }
  if (pts[pts.length - 1] !== raw[raw.length - 1]) pts.push(raw[raw.length - 1]);
  for (let pass = 0; pass < 2 && pts.length > 2; pass++) {
    pts = pts.map((p, i) => (i === 0 || i === pts.length - 1 ? p : { x: (pts[i - 1].x + 2 * p.x + pts[i + 1].x) / 4, y: (pts[i - 1].y + 2 * p.y + pts[i + 1].y) / 4 }));
  }
  if (pts.length < 3) return pts;
  const out: Pt[] = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const p0 = i === 1 ? pts[0] : { x: (pts[i - 1].x + pts[i].x) / 2, y: (pts[i - 1].y + pts[i].y) / 2 };
    const c = pts[i];
    const p1 = { x: (pts[i].x + pts[i + 1].x) / 2, y: (pts[i].y + pts[i + 1].y) / 2 };
    const n = Math.max(2, Math.min(12, Math.ceil(Math.hypot(p1.x - p0.x, p1.y - p0.y) / 2)));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      out.push({ x: (1 - t) ** 2 * p0.x + 2 * (1 - t) * t * c.x + t ** 2 * p1.x, y: (1 - t) ** 2 * p0.y + 2 * (1 - t) * t * c.y + t ** 2 * p1.y });
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** A horizontal line's price, always shown on the price scale in the line's colour (the scale's own
 *  font and size), as TradingView does. */
function priceTag({ overlay, coordinates, precision, bounding }: { overlay: { extendData: unknown; points: { value?: number }[] }; coordinates: Pt[]; precision: { price: number }; bounding: { width: number } }) {
  const v = Number(overlay.points[0]?.value);
  if (!coordinates[0] || !Number.isFinite(v)) return [];
  const color = extOf(overlay).style?.color ?? "#2962ff";
  if (extOf(overlay).style?.tag === false) return [];
  const text = v.toLocaleString("en-US", { minimumFractionDigits: precision.price, maximumFractionDigits: precision.price });
  return [
    {
      type: "text",
      ignoreEvent: true,
      attrs: { x: 0, y: coordinates[0].y, text, align: "left", baseline: "middle", width: bounding.width },
      styles: { color: "#ffffff", backgroundColor: color, size: 12, family: TV_FONT, weight: 600, paddingLeft: 6, paddingRight: 6, paddingTop: 3, paddingBottom: 3, borderRadius: 2, borderSize: 0 },
    },
  ];
}

type Figures = NonNullable<OverlayTemplate["createPointFigures"]>;
const worded = new Set<string>();
/** A tool's own picture, with the member's words on it (extendData.text). */
function withWords(name: string, draw: OverlayTemplate["createPointFigures"]): Figures {
  return (p) => {
    const own = draw?.(p) ?? [];
    const ext = extOf(p.overlay);
    if (!ext.text || ext.editing) return own;
    const c = p.coordinates.map((q, k) => ({ x: q.x + (Number(ext.fxs?.[k]) || 0) * p.barSpace.bar, y: q.y }));
    const words = wordsFigure(name, c, p.bounding, ext.text, ext.style ?? defaultStyle(name as ToolId));
    return words ? ([] as object[]).concat(own, words) as never : own;
  };
}

/**
 * KLineCharts paints a selected drawing's price and date range on both scales, as a boxed band. Its tools ask for
 * that where they are defined, and nothing passed when a drawing is made can turn it off, so each is defined
 * again without it. (A horizontal line's own price tag is separate and stays.) The tools that can carry words
 * get them in the same go.
 */
export function readyTools(): void {
  for (const name of getSupportedOverlays()) {
    const Made = getOverlayClass(name) as (new () => OverlayTemplate) | null;
    if (!Made) continue;
    const t = new Made();
    const words = WORDS.has(name) && !worded.has(name);
    if (!words && !t.needDefaultXAxisFigure && !t.needDefaultYAxisFigure) continue;
    if (words) worded.add(name);
    registerOverlay({ ...t, name, needDefaultXAxisFigure: false, needDefaultYAxisFigure: false, ...(words ? { createPointFigures: withWords(name, t.createPointFigures) } : {}) });
  }
}

let proLoaded: Promise<boolean> | null = null;

/** KLineCharts Pro registers its overlays with KLineCharts when it loads. */
export function loadProOverlays(): Promise<boolean> {
  proLoaded ??= import("@klinecharts/pro").then(
    () => {
      registerRect();
      registerCircle();
      readyTools();
      return true;
    },
    () => false,
  );
  return proLoaded;
}

/** The 8 handles of a rectangle (TradingView's): corners, then the middles of the left, right, top and
 *  bottom edges. Pixel positions from its two saved corners. */
/** An emoji's box corners (top-left, top-right, bottom-left, bottom-right) around its centre. */
export function emojiCorners(c: Pt, size: number): Pt[] {
  const h = size * 0.6 + 2;
  return [{ x: c.x - h, y: c.y - h }, { x: c.x + h, y: c.y - h }, { x: c.x - h, y: c.y + h }, { x: c.x + h, y: c.y + h }];
}
/** The emoji size whose box corner sits at this distance from the centre (inverse of emojiCorners). */
export const emojiSizeFor = (half: number) => Math.round(Math.max(12, Math.min(160, (half - 2) / 0.6)));

export function rectHandles(a: Pt, b: Pt): Pt[] {
  const [x0, x1] = [Math.min(a.x, b.x), Math.max(a.x, b.x)];
  const [y0, y1] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
  const xm = (x0 + x1) / 2;
  const ym = (y0 + y1) / 2;
  return [
    { x: x0, y: y0 }, { x: x1, y: y0 }, { x: x0, y: y1 }, { x: x1, y: y1 },
    { x: x0, y: ym }, { x: x1, y: ym }, { x: xm, y: y0 }, { x: xm, y: y1 },
  ];
}

/** The smallest box around the points: top-left, bottom-right. */
export function bboxOf(pts: Pt[]): [Pt, Pt] {
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  return [{ x: Math.min(...xs), y: Math.min(...ys) }, { x: Math.max(...xs), y: Math.max(...ys) }];
}
/** The Text tool's handle: the middle of its right edge (drag it to set the lines' width). */
export function textHandle(at: Pt, text: string, s: DrawStyle): Pt {
  const b = textBox(at, text, s);
  return { x: b.x1 + 2, y: (b.y0 + b.y1) / 2 };
}
/** A round white handle with a blue ring (every drawing's resize handles look the same). */
export const handleFigure = (p: Pt) => ({ type: "circle", ignoreEvent: true, attrs: { x: p.x, y: p.y, r: 4.5 }, styles: { style: "stroke_fill", color: "#ffffff", borderColor: "#2962ff", borderSize: 1.5 } });
function boxFigures(a: Pt, b: Pt, handles: Pt[]): object[] {
  return [
    { type: "rect", ignoreEvent: true, attrs: { x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y }, styles: { style: "stroke", borderColor: "#2962ff", borderSize: 1, borderStyle: "dashed", borderDashedValue: [3, 3], color: "rgba(0,0,0,0)" } },
    ...handles.map(handleFigure),
  ];
}
/** A circle's 4 handles on its ring: left, right, top, bottom. */
export function circleHandles(c: Pt, r: number): Pt[] {
  return [{ x: c.x - r, y: c.y }, { x: c.x + r, y: c.y }, { x: c.x, y: c.y - r }, { x: c.x, y: c.y + r }];
}

/** The circle: its centre, and a point on the ring. Drag inside to move it; when selected, 4 round
 *  handles on the ring resize it (no handle in the centre). ChartApp does the resizing. */
function registerCircle() {
  registerOverlay({
    name: "circle",
    totalStep: 3,
    needDefaultPointFigure: false,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    styles: { circle: { color: "rgba(22, 119, 255, 0.15)" } },
    createPointFigures: ({ overlay, coordinates: e }) => {
      if (e.length < 2) return [];
      const r = Math.hypot(e[1].x - e[0].x, e[1].y - e[0].y);
      const figures: object[] = [{ type: "circle", attrs: { x: e[0].x, y: e[0].y, r }, styles: { style: "stroke_fill" } }];
      if (extOf(overlay).handles) for (const p of circleHandles(e[0], r)) figures.push(handleFigure(p));
      return figures as never;
    },
  });
}

/** The rectangle as on TradingView: drag inside to move it; when selected, 8 square handles (corners
 *  resize both ways, side edges the width, top / bottom edges the height; ChartApp does the dragging).
 *  Still two corner points, so saved rectangles load as before. */
function registerRect() {
  registerOverlay({
    name: "rect",
    totalStep: 3,
    needDefaultPointFigure: false,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    styles: { polygon: { color: "rgba(22, 119, 255, 0.15)" } },
    createPointFigures: ({ overlay, coordinates, barSpace }) => {
      if (coordinates.length < 2) return [];
      const fxs = extOf(overlay).fxs ?? [];
      // Each corner may sit part way between bars (resized freely, not snapped to candles).
      const e = coordinates.map((c, k) => ({ x: c.x + (Number(fxs[k]) || 0) * barSpace.bar, y: c.y }));
      const figures: object[] = [
        { type: "polygon", attrs: { coordinates: [e[0], { x: e[1].x, y: e[0].y }, e[1], { x: e[0].x, y: e[1].y }] }, styles: { style: "stroke_fill" } },
      ];
      if ((overlay.extendData as { handles?: boolean } | null)?.handles) {
        for (const p of rectHandles(e[0], e[1])) figures.push(handleFigure(p));
      }
      return figures as never;
    },
  });
}

// ── Saving ───────────────────────────────────────────────────────────────────

/** One saved drawing: tool, points (time + price; `a` = bars past the last candle, for points drawn in
 * the empty space on the right) and, for text, its words. */
export interface SavedDrawing {
  name: ToolId;
  points: { t: number; v: number; a?: number }[];
  text?: string;
  /** The Emoji tool's character. */
  emoji?: string;
  lock?: boolean;
  /** Its look (colour, thickness, fill…). */
  style?: DrawStyle;
  /** Brush: the stroke as [bars from the point, price] pairs. */
  path?: number[];
  /** Text, emoji: how far past its bar, in bars (moved freely, not snapped to a candle). */
  fx?: number;
  /** Rectangle: the same, for each corner. */
  fxs?: number[];
  /** Hidden from the Object tree's Drawings tab (kept, not shown). */
  hidden?: boolean;
}

export const MAX_PATH = 1600;

const KNOWN = new Set<string>(ALL_TOOLS.map((t) => t.id));

/** Only well-formed drawings of known tools come back from storage. */
export function cleanDrawings(raw: unknown): SavedDrawing[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((d): d is SavedDrawing => {
      if (!d || typeof d !== "object") return false;
      const o = d as SavedDrawing;
      return (
        KNOWN.has(o.name) &&
        Array.isArray(o.points) &&
        o.points.length > 0 &&
        o.points.length <= 400 &&
        o.points.every((p) => Number.isFinite(p?.t) && Number.isFinite(p?.v) && (p.a === undefined || (Number.isInteger(p.a) && p.a > 0 && p.a <= 1000))) &&
        (o.text === undefined || (typeof o.text === "string" && o.text.length <= 1000)) &&
        (o.emoji === undefined || (typeof o.emoji === "string" && o.emoji.length <= 16)) &&
        (o.path === undefined || (Array.isArray(o.path) && o.path.length <= MAX_PATH && o.path.length % 2 === 0 && o.path.every(Number.isFinite)))
      );
    })
    .slice(0, 200)
    .map((d) => {
      const style = cleanStyle(d.style);
      return {
        name: d.name,
        points: d.points.map((p) => ({ t: p.t, v: p.v, ...(p.a ? { a: p.a } : {}) })),
        ...(d.text ? { text: d.text } : {}),
        ...(d.emoji ? { emoji: d.emoji } : {}),
        ...(d.lock ? { lock: true } : {}),
        ...(style ? { style } : {}),
        ...(d.path ? { path: d.path } : {}),
        ...(Number.isFinite(d.fx) && Math.abs(d.fx!) < 1000 ? { fx: d.fx } : {}),
        ...(d.hidden === true ? { hidden: true } : {}),
        ...(Array.isArray(d.fxs) && d.fxs.length <= 2 && d.fxs.every((f) => Number.isFinite(f) && Math.abs(f) < 1) ? { fxs: d.fxs } : {}),
      };
    });
}
