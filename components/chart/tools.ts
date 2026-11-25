// Drawing tools: KLineCharts' own overlays, KLineCharts Pro's extra ones (rectangle, arrow, Fibonacci
// extension, triangle, circle) and a text label of our own.
import { registerOverlay } from "klinecharts";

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
  | "lbBrush"
  | "lbEmoji";

export interface Tool {
  id: ToolId;
  label: string;
  /** Needs KLineCharts Pro's overlays (loaded after the chart). */
  pro?: boolean;
}

/** The sidebar, in TradingView's order (members can drag them into their own order). */
export const MAIN_TOOLS: Tool[] = [
  { id: "segment", label: "Trend line" },
  { id: "horizontalStraightLine", label: "Horizontal line" },
  { id: "rect", label: "Rectangle", pro: true },
  { id: "circle", label: "Circle", pro: true },
  { id: "lbPath", label: "Path" },
  { id: "lbText", label: "Text" },
  { id: "arrow", label: "Arrow", pro: true },
  { id: "lbCurve", label: "Curve" },
  { id: "horizontalRayLine", label: "Horizontal ray" },
  { id: "lbRange", label: "Price range" },
  { id: "lbBrush", label: "Brush" },
  { id: "lbEmoji", label: "Emoji" },
];

/** Under "More". */
export const MORE_TOOLS: Tool[] = [
  { id: "rayLine", label: "Ray" },
  { id: "priceLine", label: "Price line" },
  { id: "verticalStraightLine", label: "Vertical line" },
  { id: "parallelStraightLine", label: "Parallel channel" },
  { id: "priceChannelLine", label: "Price channel" },
  { id: "fibonacciLine", label: "Fib retracement" },
  { id: "fibonacciExtension", label: "Fib extension", pro: true },
  { id: "triangle", label: "Triangle", pro: true },
];

/** Drawn by pressing and dragging (as on TradingView); clicking point by point still works. */
export const DRAG_TOOLS = new Set<ToolId>(["segment", "rect", "circle", "arrow", "lbRange", "rayLine", "fibonacciLine", "lbBrush"]);

export const ALL_TOOLS = [...MAIN_TOOLS, ...MORE_TOOLS];

let textRegistered = false;

type Pt = { x: number; y: number };
const LINE = { style: "solid" as const, color: "#2962ff", size: 1.5, dashedValue: [] as number[] };

/** A text label at one point; its words live in extendData.text. */
export function registerTextOverlay() {
  if (textRegistered) return;
  textRegistered = true;
  registerOverlay({
    name: "lbText",
    totalStep: 2,
    needDefaultPointFigure: true,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ coordinates, overlay }) => {
      const text = String((overlay.extendData as { text?: string } | null)?.text ?? "Text");
      return [
        {
          type: "text",
          attrs: { x: coordinates[0].x, y: coordinates[0].y, text, align: "left", baseline: "bottom" },
          styles: { paddingLeft: 2, paddingRight: 2, paddingTop: 2, paddingBottom: 2, size: 14, weight: 500 },
        },
      ];
    },
  });

  // Path: a line through any number of points; double-click (or double-tap) ends it.
  registerOverlay({
    name: "lbPath",
    totalStep: 40,
    needDefaultPointFigure: true,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ coordinates }) => (coordinates.length > 1 ? [{ type: "line", attrs: { coordinates }, styles: LINE }] : []),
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
      if (!m) return [{ type: "line", attrs: { coordinates: [a, b] }, styles: LINE }];
      // Quadratic curve passing through m at its middle.
      const c = { x: 2 * m.x - (a.x + b.x) / 2, y: 2 * m.y - (a.y + b.y) / 2 };
      const pts: Pt[] = [];
      for (let k = 0; k <= 40; k++) {
        const t = k / 40;
        pts.push({ x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * c.x + t ** 2 * b.x, y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * c.y + t ** 2 * b.y });
      }
      return [{ type: "line", attrs: { coordinates: pts }, styles: LINE }];
    },
  });

  // Price range: the move between two prices, in points and percent.
  registerOverlay({
    name: "lbRange",
    totalStep: 3,
    needDefaultPointFigure: true,
    needDefaultXAxisFigure: true,
    needDefaultYAxisFigure: true,
    createPointFigures: ({ coordinates, overlay, precision }) => {
      if (coordinates.length < 2) return [];
      const [a, b] = coordinates as Pt[];
      const v0 = Number(overlay.points[0]?.value);
      const v1 = Number(overlay.points[1]?.value);
      const diff = v1 - v0;
      const pct = v0 ? (diff / v0) * 100 : 0;
      const up = diff >= 0;
      const color = up ? "#2962ff" : "#f23645";
      const x = (a.x + b.x) / 2;
      const label = `${up ? "+" : "−"}${Math.abs(diff).toFixed(precision.price)} (${up ? "+" : "−"}${Math.abs(pct).toFixed(2)}%)`;
      return [
        {
          type: "polygon",
          attrs: { coordinates: [{ x: a.x, y: a.y }, { x: b.x, y: a.y }, { x: b.x, y: b.y }, { x: a.x, y: b.y }] },
          styles: { style: "fill", color: up ? "rgba(41,98,255,0.12)" : "rgba(242,54,69,0.12)" },
          ignoreEvent: false,
        },
        { type: "line", attrs: { coordinates: [{ x, y: a.y }, { x, y: b.y }] }, styles: { ...LINE, color } },
        { type: "line", attrs: { coordinates: [{ x: x - 5, y: b.y + (up ? 6 : -6) }, { x, y: b.y }, { x: x + 5, y: b.y + (up ? 6 : -6) }] }, styles: { ...LINE, color } },
        {
          type: "text",
          ignoreEvent: true,
          attrs: { x, y: up ? Math.min(a.y, b.y) - 6 : Math.max(a.y, b.y) + 6, text: label, align: "center", baseline: up ? "bottom" : "top" },
          styles: { color: "#ffffff", backgroundColor: color, size: 12, paddingLeft: 6, paddingRight: 6, paddingTop: 3, paddingBottom: 3, borderRadius: 3 },
        },
      ];
    },
  });

  // Brush: a freehand line (its points come from the drag).
  registerOverlay({
    name: "lbBrush",
    totalStep: 2,
    needDefaultPointFigure: false,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ coordinates }) => (coordinates.length > 1 ? [{ type: "line", attrs: { coordinates }, styles: { ...LINE, size: 2 } }] : []),
  });

  // Emoji: one character at a point, from the picker (extendData.emoji).
  registerOverlay({
    name: "lbEmoji",
    totalStep: 2,
    needDefaultPointFigure: false,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ coordinates, overlay }) => [
      {
        type: "text",
        attrs: { x: coordinates[0].x, y: coordinates[0].y, text: String((overlay.extendData as { emoji?: string } | null)?.emoji ?? "🙂"), align: "center", baseline: "middle" },
        styles: { size: 28, backgroundColor: "rgba(0,0,0,0)", color: "#000000", paddingLeft: 0, paddingRight: 0, paddingTop: 0, paddingBottom: 0 },
      },
    ],
  });
}

let proLoaded: Promise<boolean> | null = null;

/** KLineCharts Pro registers its overlays with KLineCharts when it loads. */
export function loadProOverlays(): Promise<boolean> {
  proLoaded ??= import("@klinecharts/pro").then(
    () => true,
    () => false,
  );
  return proLoaded;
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
}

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
        (o.text === undefined || (typeof o.text === "string" && o.text.length <= 200)) &&
        (o.emoji === undefined || (typeof o.emoji === "string" && o.emoji.length <= 16))
      );
    })
    .slice(0, 200)
    .map((d) => ({ name: d.name, points: d.points.map((p) => ({ t: p.t, v: p.v, ...(p.a ? { a: p.a } : {}) })), ...(d.text ? { text: d.text } : {}), ...(d.emoji ? { emoji: d.emoji } : {}), ...(d.lock ? { lock: true } : {}) }));
}
