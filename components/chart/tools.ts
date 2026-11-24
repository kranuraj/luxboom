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
  | "lbText";

export interface Tool {
  id: ToolId;
  label: string;
  /** Needs KLineCharts Pro's overlays (loaded after the chart). */
  pro?: boolean;
}

export const MAIN_TOOLS: Tool[] = [
  { id: "segment", label: "Trend line" },
  { id: "rayLine", label: "Ray" },
  { id: "horizontalStraightLine", label: "Horizontal line" },
  { id: "horizontalRayLine", label: "Horizontal ray" },
  { id: "priceLine", label: "Price line" },
  { id: "parallelStraightLine", label: "Parallel channel" },
  { id: "fibonacciLine", label: "Fib retracement" },
  { id: "rect", label: "Rectangle", pro: true },
  { id: "lbText", label: "Text" },
];

export const MORE_TOOLS: Tool[] = [
  { id: "verticalStraightLine", label: "Vertical line" },
  { id: "priceChannelLine", label: "Price channel" },
  { id: "fibonacciExtension", label: "Fib extension", pro: true },
  { id: "arrow", label: "Arrow", pro: true },
  { id: "triangle", label: "Triangle", pro: true },
  { id: "circle", label: "Circle", pro: true },
];

export const ALL_TOOLS = [...MAIN_TOOLS, ...MORE_TOOLS];

let textRegistered = false;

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
        o.points.length <= 10 &&
        o.points.every((p) => Number.isFinite(p?.t) && Number.isFinite(p?.v) && (p.a === undefined || (Number.isInteger(p.a) && p.a > 0 && p.a <= 1000))) &&
        (o.text === undefined || (typeof o.text === "string" && o.text.length <= 200))
      );
    })
    .slice(0, 200)
    .map((d) => ({ name: d.name, points: d.points.map((p) => ({ t: p.t, v: p.v, ...(p.a ? { a: p.a } : {}) })), ...(d.text ? { text: d.text } : {}), ...(d.lock ? { lock: true } : {}) }));
}
