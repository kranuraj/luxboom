// LuxBoom, LuxRS and LuxVol as KLineCharts indicators. They only draw: every value arrives finished
// from the server in the page's payload (indicator.extendData).
import { EQV_BODY, eqvSlotOf } from "./equivolume";
import { registerIndicator as registerKLineIndicator, IndicatorSeries, type IndicatorDrawParams, type KLineData } from "klinecharts";
import type { Pac, PacBreak, PacOb, PacZone } from "@/lib/chart/pac";
import type { ChartPayload, Num } from "@/lib/chart/payload";
import { adrBand } from "@/lib/adr";
import { fieldWidth, STYLE_FIELDS, type LineStyles } from "./lineStyles";
import type { TightInputs } from "@/lib/chart/tight-prefs";
import type { Palette } from "./palette";

export interface BoomOptions {
  emas: [boolean, boolean, boolean, boolean];
  /** A faint band around the shown EMAs (10, 20, 50), so their overlap is easy to see. */
  emaCloud?: boolean;
  /** DVRS: which parts show, and the average of its line. */
  dvrsBg: boolean;
  dvrsAvgOn: boolean;
  dvrsNewHigh: boolean;
  dvrsBefore: boolean;
  dvrsCross: boolean;
  /** The line's own Trend and Momentum Scores in DVRS's table. */
  dvrsScores: boolean;
  dvrsType: "ema" | "sma";
  dvrsLength: number;
  volumeCandles: boolean;
  signals: boolean;
  breakout: boolean;
  golden: boolean;
  ayq: boolean;
  channel: boolean;
  /** The deviation channel runs on to the chart's right edge (TradingView's "Extend right"). */
  channelExtend: boolean;
  /** Price action, and each of its parts. */
  pac: boolean;
  pacSwing: boolean;
  pacInternal: boolean;
  pacOb: boolean;
  pacIob: boolean;
  pacEqual: boolean;
  pacZones: boolean;
  pacExtremes: boolean;
  pacFvg: boolean;
  /** LuxBoom's signal lines, apart from the dots. */
  greenLine: boolean;
  redLine: boolean;
  /** A small light ▲ over the candle where momentum starts (RSI first above 70). */
  momentum: boolean;
  /** Order blocks shown on each side (nearest to the last price first). */
  pacObCount: number;
  /** Fair value gaps shown: the latest N (the server keeps 8). */
  pacFvgCount: number;
  /** LuxSuper: bars the band is moved to the right (0–5). */
  auraOffset?: number;
  /** LuxSuper: fill fades from the fill colour (top) to the gradient colour (bottom). */
  auraGradient?: boolean;
  /** Candle patterns. */
  cpEngulf: boolean;
  cpHammer: boolean;
  cpInside: boolean;
  /** Double bottom (W, neckline, breakout, target). */
  cpDouble: boolean;
  /** Double top (M, neckline, breakdown, target). */
  cpDoubleTop: boolean;
  /** VCP (volatility contraction pattern): its contractions in pencil, depths, pivot, breakout. */
  cpVcp: boolean;
  cpBreak: boolean;
  cpBoth: boolean;
  cpContext: boolean;
  cpTiny: boolean;
  /** Bars from the right edge (0: all). */
  cpLast: number;
  pacPoints: boolean;
  /** Anchored VWAP lines. */
  avwapBreakout: boolean;
  avwapDot: boolean;
  avwapHigh: boolean;
  avwapLow: boolean;
  table: boolean;
  /** Which rows the info table shows. */
  tableRows: TableRows;
  /** The ticker and timeframe, large and faint behind the candles (TradingView's symbol watermark). */
  /** Off by default (owner, 26 Nov 2026). A new name, so settings saved with the old "on" start off too. */
  symbolMark: boolean;
  /** Its colour with opacity (#rrggbbaa); empty = the theme's text colour, very faint. */
  watermarkColor: string;
  /** Where it sits: a corner or the centre. */
  watermarkPos: WatermarkPos;
  /** Its size, 1 (small) to 4 (the full, original size). */
  watermarkSize: number;
  /** The Momentum mark's shape (above the candle). */
  momentumShape: MarkShape;
  /** LuxBoom's marks (Green / Red Dots, GD Breakout ◆, Momentum mark): 1 (as before), 2 or 3 (bigger). */
  markSize: number;
}
export type MarkShape = "triangle" | "star" | "plus" | "arrow" | "cross";
export const MARK_SHAPES: { id: MarkShape; label: string }[] = [
  { id: "triangle", label: "Triangle" },
  { id: "star", label: "Star" },
  { id: "plus", label: "Plus" },
  { id: "arrow", label: "Arrow" },
  { id: "cross", label: "Cross" },
];
/** Scale for each mark size step. */
export const markScale = (n: number | undefined) => [1, 1.3, 1.6][Math.max(1, Math.min(3, Math.round(n ?? 1))) - 1];

/** A mark whose bottom centre sits at (cx, base), `s` its half width. */
export function drawMarkShape(ctx: CanvasRenderingContext2D, shape: MarkShape, cx: number, base: number, s: number) {
  const cy = base - s;
  ctx.beginPath();
  if (shape === "star") {
    // Five points with slightly rounded tips.
    const outer = s * 1.3;
    const inner = outer * 0.45;
    const pts: [number, number][] = [];
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      const r = k % 2 ? inner : outer;
      pts.push([cx + r * Math.cos(a), cy + 0.1 * s + r * Math.sin(a)]);
    }
    ctx.lineJoin = "round";
    ctx.moveTo((pts[0][0] + pts[9][0]) / 2, (pts[0][1] + pts[9][1]) / 2);
    for (let k = 0; k < 10; k++) {
      const p = pts[k];
      const n = pts[(k + 1) % 10];
      ctx.arcTo(p[0], p[1], (p[0] + n[0]) / 2, (p[1] + n[1]) / 2, k % 2 ? 0.05 * s : 0.14 * s);
    }
    ctx.closePath();
    ctx.fill();
    return;
  }
  if (shape === "plus" || shape === "cross") {
    const t = Math.max(1.2, s * 0.42);
    ctx.save();
    ctx.translate(cx, cy);
    if (shape === "cross") ctx.rotate(Math.PI / 4);
    const a = shape === "cross" ? s * 1.15 : s;
    ctx.fillRect(-a, -t / 2, 2 * a, t);
    ctx.fillRect(-t / 2, -a, t, 2 * a);
    ctx.restore();
    return;
  }
  if (shape === "arrow") {
    // An upward arrow: head and a short stem.
    const w = s * 0.4;
    ctx.moveTo(cx, base - 2 * s);
    ctx.lineTo(cx + s, base - s);
    ctx.lineTo(cx + w, base - s);
    ctx.lineTo(cx + w, base);
    ctx.lineTo(cx - w, base);
    ctx.lineTo(cx - w, base - s);
    ctx.lineTo(cx - s, base - s);
    ctx.closePath();
    ctx.fill();
    return;
  }
  ctx.moveTo(cx, base - 2 * s);
  ctx.lineTo(cx - s, base);
  ctx.lineTo(cx + s, base);
  ctx.closePath();
  ctx.fill();
}
export type WatermarkPos = "tl" | "tr" | "c" | "bl" | "br";

export type TableRow = "adr" | "rsi" | "from52" | "high52" | "ema10";
export type TableRows = Record<TableRow, boolean>;
export const TABLE_ROWS: { id: TableRow; label: string }[] = [
  { id: "adr", label: "ADR %" },
  { id: "rsi", label: "RSI" },
  { id: "from52", label: "From 52-week high" },
  { id: "high52", label: "52-week high price" },
  { id: "ema10", label: "Distance from EMA 10" },
];

export const DEFAULT_BOOM: BoomOptions = {
  dvrsBg: true,
  dvrsAvgOn: true,
  dvrsNewHigh: true,
  dvrsBefore: true,
  dvrsCross: true,
  dvrsScores: true,
  dvrsType: "ema",
  dvrsLength: 21,
  emas: [true, true, true, true],
  emaCloud: false,
  volumeCandles: true,
  signals: true,
  breakout: true,
  golden: true,
  ayq: true,
  channel: true,
  channelExtend: false,
  pac: false,
  pacSwing: true,
  pacInternal: true,
  pacOb: true,
  pacIob: false,
  pacEqual: true,
  pacZones: true,
  pacExtremes: true,
  pacFvg: true,
  greenLine: true,
  redLine: true,
  momentum: true,
  pacObCount: 2,
  pacFvgCount: 5,
  auraOffset: 1,
  cpEngulf: true,
  cpHammer: true,
  cpInside: true,
  cpDouble: true,
  cpDoubleTop: true,
  cpVcp: true,
  cpBreak: true,
  cpBoth: false,
  cpContext: true,
  cpTiny: true,
  cpLast: 60,
  pacPoints: false,
  avwapBreakout: true,
  avwapDot: false,
  avwapHigh: true,
  avwapLow: true,
  table: true,
  tableRows: { adr: true, rsi: true, from52: true, high52: false, ema10: false },
  symbolMark: false,
  watermarkColor: "",
  watermarkPos: "c",
  watermarkSize: 4,
  momentumShape: "triangle",
  markSize: 1,
};

export interface Extend {
  p: ChartPayload;
  pal: Palette;
  boom: BoomOptions;
  compact: boolean;
  /** The member's line thickness choices (colours are already in `pal`). */
  styles: LineStyles;
  /** Chart type: plain candles, bars (open and close as ticks), volume candles (width by volume, as on TradingView) or Heikin Ashi. */
  kind?: "candles" | "bars" | "volume" | "ha" | "line";
  /** TTM Squeeze worked out with the member's own inputs (else the chart's, at the defaults). */
  sqz?: ChartPayload["sqz"];
  /** Tight pivots: the lines and readings for the member's inputs, and how to show them. */
  tight?: { data?: { r: (number | null)[]; lines: [number, number, number][] }; is: TightInputs };
}

/** A line's thickness: the member's choice, else the default. */
function lw(ext: Extend, id: string): number {
  const f = Object.values(STYLE_FIELDS).flat().find((x) => x.id === id);
  return f ? fieldWidth(ext.styles, f, ext.compact) : 1;
}

/** Fills one full-height column per bar, joining neighbours of the same colour into one block
 * (separate translucent columns overlap or leave hairline gaps, which look like grid lines). */
function fillColumns(
  ctx: CanvasRenderingContext2D,
  from: number,
  to: number,
  color: (i: number) => string | null,
  x: (i: number) => number,
  half: number,
  height: number,
) {
  let runStart = -1;
  let runColor: string | null = null;
  const flush = (end: number) => {
    if (runColor === null || runStart < 0) return;
    const left = Math.round(x(runStart) - half);
    const right = Math.round(x(end) + half);
    ctx.fillStyle = runColor;
    ctx.fillRect(left, 0, right - left, height);
  };
  for (let i = from; i < to; i++) {
    const c = color(i);
    if (c !== runColor) {
      flush(i - 1);
      runStart = i;
      runColor = c;
    }
  }
  flush(to - 1);
}

/** The site's font list (TradingView's system fonts). */
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Trebuchet MS', Roboto, Ubuntu, sans-serif";

/** A table cell: its label in the plain text colour, then its value in `color`. */
type Cell = { label: string; value: string; color: string };

/** All three panels' tables share one look: everything on one row. */
const oneRow = (cells: Cell[]) => (cells.length ? [cells] : []);
const tableSize = (compact: boolean) => (compact ? 11 : 12);

/** ADR % by the scanner's bands (lib/adr.ts), in the tables' one green / grey / red:
 * good, sweet spot and high (3%+) green, average (2–3%) grey, skip (under 2%) red. */
function adrColor(v: number, pal: Palette) {
  const band = adrBand(v).band;
  return band === "skip" ? pal.bear : band === "average" ? pal.neutral : pal.bull;
}
/** RSI as on the scanner: green at 55 and above, red below 45. */
function rsiColor(v: number, pal: Palette) {
  return v >= 55 ? pal.bull : v < 45 ? pal.bear : pal.neutral;
}

/** A small table drawn on the chart (the Pine indicators' tables), in a row or a column. */
function drawTable(
  ctx: CanvasRenderingContext2D,
  rowsIn: Cell[][],
  corner: "top-right" | "top-left" | "bottom-left" | "bottom-right",
  width: number,
  height: number,
  pal: Palette,
  size: number,
  topOffset = 0,
  /** Stretch across the whole panel (cells share the extra room). */
  fill = false,
): number {
  let rows = rowsIn;
  if (!rows.length) return 0;
  // Fit the panel: first a smaller font and tighter cells (down to 9 px), then two rows; a table
  // never runs off the edge (a wide price scale on a phone leaves the panel narrower).
  const natural = (sz: number, pad: number, rs: Cell[][]) => {
    ctx.font = `${sz}px ${FONT}`;
    return Math.max(...rs.map((r) => r.reduce((w, c) => w + ctx.measureText(`${c.label} `).width + ctx.measureText(c.value).width + pad * 2, 0)));
  };
  let padX = 6;
  while (natural(size, padX, rows) > width - 1 && (size > 9 || padX > 4)) {
    if (padX > 4) padX -= 1;
    else size -= 1;
  }
  if (rows.length === 1 && natural(size, padX, rows) > width - 1 && rows[0].length > 1) {
    const half = Math.ceil(rows[0].length / 2);
    rows = [rows[0].slice(0, half), rows[0].slice(half)];
  }
  ctx.font = `${size}px ${FONT}`;
  const rowH = size + 8;
  const cols = Math.max(...rows.map((r) => r.length));
  const textW = (cell: Cell) => ctx.measureText(`${cell.label} `).width + ctx.measureText(cell.value).width;
  const colW = Array.from({ length: cols }, (_, c) => Math.max(...rows.map((r) => (r[c] ? textW(r[c]) : 0))) + padX * 2);
  if (fill && rows.length === 1) {
    const natural = colW.reduce((a, b) => a + b, 0);
    const extra = Math.max(0, width - 1 - natural);
    for (let c = 0; c < colW.length; c++) colW[c] += extra / colW.length;
  }
  const w = colW.reduce((a, b) => a + b, 0);
  const h = rowH * rows.length;
  // Flush against the panel's edge (top corner of its section), with no gap around it.
  const x0 = corner.endsWith("left") ? 0 : width - w - 1;
  const y0 = corner.startsWith("top") ? topOffset : height - h - 1;
  ctx.lineWidth = 1;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  // Each row is its own strip, only as wide as its cells (a short second row doesn't draw empty boxes).
  rows.forEach((r, ri) => {
    const rowW = r.reduce((sum, _c, ci) => sum + colW[ci], 0);
    const rx = corner.endsWith("left") ? x0 : x0 + w - rowW;
    const ry = y0 + ri * rowH;
    const L = Math.round(rx) + 0.5;
    const T = Math.round(ry) + 0.5;
    const R = L + Math.round(rowW);
    const B = T + Math.round(rowH);
    // Solid to the whole pixel and right up to the panel's edge on that side: no 1 px seam where lines
    // or drawings behind could show through (the outline below stays on the half pixel, crisp).
    ctx.fillStyle = pal.tableBg;
    const fx0 = corner.endsWith("left") ? 0 : Math.floor(L - 0.5);
    const fx1 = corner.endsWith("left") ? Math.ceil(R + 0.5) : width;
    const fy0 = Math.floor(T - 0.5);
    ctx.fillRect(fx0, fy0, fx1 - fx0, Math.ceil(B + 0.5) - fy0);
    // Edges that touch the panel's edge are left out: the panel's own divider (or the price scale's
    // line) is already there, so the two would read as one thick line.
    ctx.strokeStyle = pal.tableRule;
    ctx.beginPath();
    if (T > 1) {
      ctx.moveTo(L, T);
      ctx.lineTo(R, T);
    }
    ctx.moveTo(L, B);
    ctx.lineTo(R, B);
    if (L > 1) {
      ctx.moveTo(L, T);
      ctx.lineTo(L, B);
    }
    if (R < width - 1) {
      ctx.moveTo(R, T);
      ctx.lineTo(R, B);
    }
    ctx.stroke();
    let x = rx;
    r.forEach((cell, ci) => {
      const ty = ry + rowH / 2 + 0.5;
      ctx.fillStyle = pal.label;
      ctx.fillText(`${cell.label} `, x + padX, ty);
      ctx.fillStyle = cell.color;
      ctx.fillText(cell.value, x + padX + ctx.measureText(`${cell.label} `).width, ty);
      if (ci > 0) {
        ctx.beginPath();
        ctx.moveTo(Math.round(x) + 0.5, ry);
        ctx.lineTo(Math.round(x) + 0.5, ry + rowH);
        ctx.strokeStyle = pal.tableRule;
        ctx.stroke();
      }
      x += colW[ci];
    });
  });
  return y0 + h;
}

/**
 * Room each indicator panel needs at its top (its table, plus labels drawn above the bars), in px.
 * The chart reads it after drawing and sets the panel's top gap, so the lines, bars and labels
 * always start below the table and never under it.
 */
export const tableRoom: Record<string, number> = {};
let roomListener: (() => void) | null = null;
let roomQueued = false;
export function onTableRoom(fn: (() => void) | null) {
  roomListener = fn;
}
function needRoom(name: string, px: number) {
  const v = Math.ceil(px);
  if (Math.abs((tableRoom[name] ?? 0) - v) < 2) return;
  tableRoom[name] = v;
  // Told once after this frame's drawing (changing the gap redraws the chart).
  if (roomListener && !roomQueued) {
    roomQueued = true;
    requestAnimationFrame(() => {
      roomQueued = false;
      roomListener?.();
    });
  }
}

/** Draws a polyline through the visible bars of a series, breaking at gaps. */
const CLOUD_ALPHA = 0.12;

/** The band from `mid − half` to `mid + half`, filled. */
function fillCloud(ctx: CanvasRenderingContext2D, mid: Num[], half: Num[], from: number, to: number, x: (i: number) => number, y: (v: number) => number, color: string) {
  const at: number[] = [];
  for (let i = Math.max(from - 1, 0); i < Math.min(to + 1, mid.length); i++) if (mid[i] !== null && half[i] != null) at.push(i);
  if (at.length < 2) return;
  ctx.fillStyle = color;
  ctx.beginPath();
  at.forEach((i, n) => (n ? ctx.lineTo(x(i), y(mid[i]! + half[i]!)) : ctx.moveTo(x(i), y(mid[i]! + half[i]!))));
  for (let n = at.length - 1; n >= 0; n--) ctx.lineTo(x(at[n]), y(mid[at[n]]! - half[at[n]]!));
  ctx.closePath();
  ctx.fill();
}

function strokeSeries(
  ctx: CanvasRenderingContext2D,
  values: Num[],
  from: number,
  to: number,
  x: (i: number) => number,
  y: (v: number) => number,
  color: string | ((i: number) => string),
  width: number,
) {
  ctx.lineWidth = width;
  ctx.lineJoin = "round";
  if (typeof color === "string") {
    ctx.strokeStyle = color;
    ctx.beginPath();
    let open = false;
    for (let i = Math.max(from - 1, 0); i < Math.min(to + 1, values.length); i++) {
      const v = values[i];
      if (v === null) {
        open = false;
        continue;
      }
      if (open) ctx.lineTo(x(i), y(v));
      else ctx.moveTo(x(i), y(v));
      open = true;
    }
    ctx.stroke();
    return;
  }
  for (let i = Math.max(from, 1); i < Math.min(to + 1, values.length); i++) {
    const a = values[i - 1];
    const b = values[i];
    if (a === null || b === null) continue;
    ctx.strokeStyle = color(i);
    ctx.beginPath();
    ctx.moveTo(x(i - 1), y(a));
    ctx.lineTo(x(i), y(b));
    ctx.stroke();
  }
}

const dot = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) => {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
};

const pct = (v: Num, digits = 2) => (v === null ? "—" : `${v.toFixed(digits)}%`);

// ── Price action (on the candles) ───────────────────────────────────────────

type Px = (i: number) => number;

/** Whole-number shares of `vols` that add up to 100 (largest remainders get the leftover points). */
export function sharePct(vols: number[], k: number): number {
  const total = vols.reduce((a, v) => a + v, 0);
  if (total <= 0 || k < 0) return 0;
  const raw = vols.map((v) => (v / total) * 100);
  const floor = raw.map(Math.floor);
  let left = 100 - floor.reduce((a, v) => a + v, 0);
  const order = raw.map((r, i) => [r - floor[i], i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) if (left-- > 0) floor[i]++;
  return floor[k];
}

/** 10.386M, 286.299K: volume as on the order blocks. */
const volM = (v: number) => (v >= 1e9 ? `${(v / 1e9).toFixed(3)}B` : v >= 1e6 ? `${(v / 1e6).toFixed(3)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(3)}K` : String(Math.round(v)));

function zone(ctx: CanvasRenderingContext2D, x1: number, x2: number, y1: number, y2: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(x1, Math.min(y1, y2), Math.max(0, x2 - x1), Math.abs(y2 - y1));
}

function tag(ctx: CanvasRenderingContext2D, text: string, cx: number, cy: number, color: string, above: boolean, size: number) {
  ctx.font = `600 ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = above ? "bottom" : "top";
  ctx.fillText(text, cx, cy + (above ? -2 : 2));
}

/** Zones behind the candles: premium / equilibrium / discount, order blocks, fair value gaps. */
/** The `count` order blocks on each side nearest the last price (distance to the block's near edge). */
function nearest(list: PacOb[], last: number, count: number): PacOb[] {
  const dist = (b: PacOb) => (last > b[1] ? last - b[1] : last < b[2] ? b[2] - last : 0);
  const pick = (up: boolean) => list.filter((b) => b[3] === up).sort((p, q) => dist(p) - dist(q)).slice(0, Math.max(0, count));
  return [...pick(true), ...pick(false)].sort((p, q) => p[0] - q[0]);
}

function drawPacZones(ctx: CanvasRenderingContext2D, a: Pac, o: BoomOptions, pal: Palette, x: Px, y: Px, right: number, compact: boolean, last: number) {
  if (o.pacZones && a.range) {
    const { from, top, bottom } = a.range;
    const x1 = x(from);
    const h = top - bottom;
    zone(ctx, x1, right, y(top), y(top - h * 0.05), pal.pacPremium);
    zone(ctx, x1, right, y(bottom + h * 0.525), y(bottom + h * 0.475), pal.pacEquilibrium);
    zone(ctx, x1, right, y(bottom + h * 0.05), y(bottom), pal.pacDiscount);
  }
  // The order blocks' figures on the right, so the zones' names can keep clear of them.
  const taken: { y: number; left: number }[] = [];
  const boxes = (list: (PacZone | PacOb)[], bull: string, bear: string) => {
    for (const b of list) {
      const [from, top, bottom, up] = b;
      const c = up ? bull : bear;
      const y1 = Math.min(y(top), y(bottom));
      const h = Math.abs(y(top) - y(bottom));
      zone(ctx, x(from), right, y(top), y(bottom), c);
      // A hairline edge on the side price comes from.
      ctx.strokeStyle = c.slice(0, 7);
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x(from), Math.round(up ? y1 : y1 + h) + 0.5);
      ctx.lineTo(right, Math.round(up ? y1 : y1 + h) + 0.5);
      ctx.stroke();
      ctx.globalAlpha = 1;
      // Volumetric order blocks: a dashed middle line, the buying (top) and selling (bottom) inside
      // the block as two bars, and its volume with its share of all blocks shown, on the right.
      if (b.length === 6) {
        const [, , , , vol, buy] = b as PacOb;
        const solid = c.slice(0, 7);
        const mid = Math.round(y1 + h / 2) + 0.5;
        // Its share of the blocks on the same side, rounded so each side adds up to 100%.
        const side = list.filter((o) => o[3] === up && o.length === 6).map((o) => (o as PacOb)[4]);
        const label = `${volM(vol)} (${sharePct(side, side.indexOf(vol))}%)`;
        ctx.font = `500 ${compact ? 10 : 11}px ${FONT}`;
        const textLeft = right - 6 - ctx.measureText(label).width;
        taken.push({ y: mid, left: textLeft });
        // The dashed line stops short of the figure, so the text reads cleanly.
        ctx.strokeStyle = solid;
        ctx.globalAlpha = 0.7;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(x(from), mid);
        ctx.lineTo(Math.max(x(from), textLeft - 8), mid);
        ctx.stroke();
        ctx.setLineDash([]);
        // Buying (top half) and selling (bottom half) as bars, scaled to the biggest block shown: a
        // longer top bar means buyers outweighed sellers there, and bigger blocks have longer bars.
        const vols = list.map((o) => (o.length === 6 ? (o as PacOb)[4] : 0));
        const most = Math.max(1, ...vols);
        const span = Math.max(0, (right - x(from)) * 0.6);
        ctx.globalAlpha = 0.3;
        ctx.fillStyle = pal.pacBull;
        ctx.fillRect(x(from), y1, span * ((vol * buy) / 100 / most), h / 2);
        ctx.globalAlpha = 0.22;
        ctx.fillStyle = pal.pacBear;
        ctx.fillRect(x(from), y1 + h / 2, span * ((vol * (100 - buy)) / 100 / most), h / 2);
        ctx.globalAlpha = 1;
        const total = vols.reduce((a, v) => a + v, 0);
        ctx.font = `500 ${compact ? 10 : 11}px ${FONT}`;
        ctx.fillStyle = solid;
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.fillText(label, right - 6, mid);
        void total;
      }
    }
  };
  if (o.pacFvg) boxes(a.fvg.slice(-Math.max(1, o.pacFvgCount ?? 5)), pal.pacFvgBull, pal.pacFvgBear);
  // Order blocks from the internal structure (as LuxAlgo shows them); swing ones on request.
  if (o.pacIob) boxes(nearest(a.swingOb, last, o.pacObCount), pal.pacIobBull, pal.pacIobBear);
  if (o.pacOb) boxes(nearest(a.internalOb, last, o.pacObCount), pal.pacObBull, pal.pacObBear);

  // The zones' names: faint, pinned to the right edge, moved left of an order block's figure that
  // sits on the same line.
  if (o.pacZones && a.range) {
    const { top, bottom } = a.range;
    const h = top - bottom;
    ctx.font = `500 ${compact ? 9 : 10}px ${FONT}`;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.globalAlpha = 0.45;
    for (const [text, at, color] of [
      ["Premium", y(top - h * 0.025), pal.pacBear],
      ["Equilibrium", y(bottom + h * 0.5), pal.muted],
      ["Discount", y(bottom + h * 0.025), pal.pacBull],
    ] as const) {
      const clash = taken.filter((t) => Math.abs(t.y - at) < 13);
      const edge = clash.length ? Math.min(...clash.map((t) => t.left)) - 12 : right - 6;
      ctx.fillStyle = color;
      ctx.fillText(text, edge, at);
    }
    ctx.globalAlpha = 1;
  }
}

/** Lines and labels over the candles: BOS / CHoCH, EQH / EQL, strong / weak high and low. */
function drawPacLines(ctx: CanvasRenderingContext2D, a: Pac, o: BoomOptions, pal: Palette, x: Px, y: Px, right: number, compact: boolean) {
  const lines = (list: PacBreak[], dashed: boolean, size: number) => {
    ctx.lineWidth = 1;
    ctx.setLineDash(dashed ? [4, 3] : []);
    for (const [from, to, price, choch, up] of list) {
      const x1 = x(from);
      const x2 = x(to);
      if (x2 < -50 || x1 > right + 50) continue;
      const c = up ? pal.pacBull : pal.pacBear;
      ctx.strokeStyle = c;
      ctx.beginPath();
      ctx.moveTo(x1, y(price));
      ctx.lineTo(x2, y(price));
      ctx.stroke();
      tag(ctx, choch ? "CHoCH" : "BOS", (x1 + x2) / 2, y(price), c, up, size);
    }
    ctx.setLineDash([]);
  };
  if (o.pacInternal) lines(a.internal, true, compact ? 9 : 10);
  if (o.pacSwing) lines(a.swing, false, compact ? 10 : 11);
  if (o.pacEqual) {
    ctx.setLineDash([2, 3]);
    ctx.lineWidth = 1;
    for (const [from, to, price, high] of a.equal) {
      const c = high ? pal.pacBear : pal.pacBull;
      ctx.strokeStyle = pal.pacEqual;
      ctx.beginPath();
      ctx.moveTo(x(from), y(price));
      ctx.lineTo(x(to), y(price));
      ctx.stroke();
      tag(ctx, high ? "EQH" : "EQL", (x(from) + x(to)) / 2, y(price), c, high, compact ? 9 : 10);
    }
    ctx.setLineDash([]);
  }
  if (o.pacPoints) {
    for (const [i, price, name] of a.points ?? []) {
      const high = name === "HH" || name === "LH";
      tag(ctx, name, x(i), y(price), high ? pal.pacBear : pal.pacBull, high, compact ? 9 : 10);
    }
  }
  if (o.pacExtremes && a.extremes) {
    const { high, low, trendUp } = a.extremes;
    ctx.lineWidth = 1;
    for (const [[i, price], isHigh] of [[high, true], [low, false]] as const) {
      const c = isHigh ? pal.pacBear : pal.pacBull;
      const strong = isHigh ? !trendUp : trendUp;
      ctx.font = `600 ${compact ? 9 : 10}px ${FONT}`;
      // The line stops short of its name.
      const nameLeft = right - 6 - ctx.measureText(`${strong ? "Strong" : "Weak"} ${isHigh ? "High" : "Low"}`).width;
      ctx.strokeStyle = c;
      ctx.beginPath();
      ctx.moveTo(x(i), y(price));
      ctx.lineTo(Math.max(x(i), nameLeft - 8), y(price));
      ctx.stroke();
      ctx.fillStyle = c;
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(`${strong ? "Strong" : "Weak"} ${isHigh ? "High" : "Low"}`, right - 6, y(price));
    }
  }
}

// ── Marks beside a candle, from any indicator, stack instead of overlapping ──
// Each mark asks for room above or below its candle and gets the space after the marks drawn before it
// in this paint (Green Dot, then ◆, then candle-pattern marks…). Cleared once the paint is done.
const stacked = new Map<string, number>();
let clearing = false;
const drawnThisPaint = new Set<string>();
/** Called as an indicator starts drawing: the same one drawing again means a new paint. */
function marksPass(name: string) {
  if (drawnThisPaint.has(name)) {
    stacked.clear();
    drawnThisPaint.clear();
  }
  drawnThisPaint.add(name);
}
function reserve(i: number, below: boolean, height: number): number {
  if (!clearing) {
    clearing = true;
    queueMicrotask(() => {
      stacked.clear();
      drawnThisPaint.clear();
      clearing = false;
    });
  }
  const key = `${i}${below ? "b" : "a"}`;
  const used = stacked.get(key) ?? 0;
  stacked.set(key, used + height);
  return used;
}

// ── Deviation channel (its own indicator, on the candles; drawn behind them) ──

/** LuxSuper: a light band between the two edges the server sends, with thin edge lines. */
function drawAura({ ctx, indicator, visibleRange, xAxis, yAxis }: IndicatorDrawParams): boolean {
  const ext = indicator.extendData as Extend | undefined;
  const a = ext?.p.aura;
  if (!ext || !a) return true;
  const off = Math.max(0, Math.min(5, Math.round(ext.boom.auraOffset ?? 1)));
  const x = (i: number) => xAxis.convertToPixel(i + off);
  const y = (v: number) => yAxis.convertToPixel(v);
  const from = Math.max(0, visibleRange.from - 1 - off);
  const to = Math.min(a.hi.length - 1, visibleRange.to + 1);
  // Runs of bars with both edges (no gaps inside a run).
  const runs: [number, number][] = [];
  let s = -1;
  for (let i = from; i <= to + 1; i++) {
    const ok = i <= to && a.hi[i] != null && a.lo[i] != null;
    if (ok && s < 0) s = i;
    if (!ok && s >= 0) { runs.push([s, i - 1]); s = -1; }
  }
  const edgeW = ext.styles.widths.auraEdge ?? 1;
  for (const [r0, r1] of runs) {
    ctx.beginPath();
    for (let i = r0; i <= r1; i++) (i === r0 ? ctx.moveTo : ctx.lineTo).call(ctx, x(i), y(a.hi[i] as number));
    for (let i = r1; i >= r0; i--) ctx.lineTo(x(i), y(a.lo[i] as number));
    ctx.closePath();
    if (ext.boom.auraGradient) {
      // Top to bottom over this stretch of the band: fill colour at the upper edge, gradient colour at the lower.
      let top = Infinity;
      let bottom = -Infinity;
      for (let i = r0; i <= r1; i++) {
        top = Math.min(top, y(a.hi[i] as number));
        bottom = Math.max(bottom, y(a.lo[i] as number));
      }
      const g = ctx.createLinearGradient(0, top, 0, bottom > top ? bottom : top + 1);
      g.addColorStop(0, ext.pal.auraFill);
      g.addColorStop(1, ext.pal.auraFill2);
      ctx.fillStyle = g;
    } else ctx.fillStyle = ext.pal.auraFill;
    ctx.fill();
    ctx.setLineDash([]);
    ctx.lineWidth = edgeW;
    ctx.strokeStyle = ext.pal.auraEdge;
    for (const edge of [a.hi, a.lo]) {
      ctx.beginPath();
      for (let i = r0; i <= r1; i++) (i === r0 ? ctx.moveTo : ctx.lineTo).call(ctx, x(i), y(edge[i] as number));
      ctx.stroke();
    }
  }
  return true;
}

function drawChan({ ctx, indicator, bounding, xAxis, yAxis }: IndicatorDrawParams): boolean {
  const ext = indicator.extendData as Extend | undefined;
  if (!ext) return true;
  const { pal } = ext;
  const x = (i: number) => xAxis.convertToPixel(i);
  const y = (v: number) => yAxis.convertToPixel(v);
  // Fills between the levels, then dashed lines.
  const ch = ext.p.boom.channel;
  if (ch) {
    const x1 = x(ch.from);
    const xEnd = x(ch.to);
    // Extend right: each level carries on in a straight line to the chart's right edge.
    const x2 = ext.boom.channelExtend ? Math.max(xEnd, bounding.width) : xEnd;
    const lvl = (m: number) => [ch.start + m * ch.sd, ch.end + m * ch.sd] as const;
    const ys = (m: number) => {
      const [s, e] = lvl(m);
      const y1 = y(s);
      const yE = y(e);
      return [y1, xEnd === x1 ? yE : y1 + ((yE - y1) * (x2 - x1)) / (xEnd - x1)] as const;
    };
    const band = (a: number, z: number, color: string) => {
      const [a1, a2] = ys(a);
      const [z1, z2] = ys(z);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x1, a1);
      ctx.lineTo(x2, a2);
      ctx.lineTo(x2, z2);
      ctx.lineTo(x1, z1);
      ctx.closePath();
      ctx.fill();
    };
    band(2, 1, pal.channelOuter);
    band(-1, -2, pal.channelOuter);
    band(1, 0, pal.channelInner);
    band(0, -1, pal.channelInner);
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1;
    ctx.strokeStyle = pal.channelLine;
    for (const m of [-2, -1, 0, 1, 2]) {
      const [s, e] = ys(m);
      ctx.beginPath();
      ctx.moveTo(x1, s);
      ctx.lineTo(x2, e);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  return true;
}

// ── LuxBoom (main pane) ──────────────────────────────────────────────────────

function drawBoom({ ctx, kLineDataList, indicator, visibleRange, bounding, barSpace, xAxis, yAxis }: IndicatorDrawParams): boolean {
  const ext = indicator.extendData as Extend | undefined;
  if (!ext) return true;
  marksPass("boom");
  const { p, pal, boom: o, compact } = ext;
  const { from, to } = visibleRange;
  const x = (i: number) => xAxis.convertToPixel(i);
  const y = (v: number) => yAxis.convertToPixel(v);
  const c = p.candles;
  const b = p.boom;
  const half = barSpace.halfGapBar;
  const inView = (i: number) => i >= from - 1 && i <= to;

  // Watermark: the ticker and timeframe, large and very faint in the middle, behind everything.
  if (o.symbolMark) {
    const label = `${p.symbol} · 1${p.tf}`;
    const scale = [0.35, 0.55, 0.75, 1][Math.max(1, Math.min(4, Math.round(o.watermarkSize ?? 4))) - 1];
    let size = Math.max(12, Math.min(72, Math.max(22, bounding.width / 7)) * scale);
    ctx.font = `600 ${size}px ${FONT}`;
    while (size > 18 && ctx.measureText(label).width > bounding.width * 0.85) {
      size -= 2;
      ctx.font = `600 ${size}px ${FONT}`;
    }
    ctx.save();
    if (o.watermarkColor) ctx.fillStyle = o.watermarkColor;
    else {
      ctx.globalAlpha = 0.07;
      ctx.fillStyle = pal.text;
    }
    const pos = o.watermarkPos ?? "c";
    const m = 16;
    const left = pos === "tl" || pos === "bl";
    const right = pos === "tr" || pos === "br";
    const top = pos === "tl" || pos === "tr";
    const bottom = pos === "bl" || pos === "br";
    ctx.textAlign = left ? "left" : right ? "right" : "center";
    ctx.textBaseline = top ? "top" : bottom ? "bottom" : "middle";
    // Top corners sit under the info table / legend row; bottom ones clear of the scale.
    ctx.fillText(label, left ? m : right ? bounding.width - m : bounding.width / 2, top ? m + 30 : bottom ? bounding.height - m : bounding.height / 2);
    ctx.restore();
  }

  // Golden Cross: full-height column on the candle.
  if (o.golden) {
    const golden = new Set(b.golden);
    fillColumns(ctx, Math.max(from - 1, 0), Math.min(to, c.close.length), (i) => (golden.has(i) ? pal.golden : null), x, barSpace.halfBar, bounding.height);
  }


  // EMA clouds, under the candles: each shown average (10, 20, 50) with a faint band in its own colour.
  // Where two bands cross, the colours add up and the overlap stands out.
  if (o.emaCloud && b.cloud) {
    ctx.save();
    ctx.globalAlpha = CLOUD_ALPHA;
    for (let k = 0; k < 3; k++) if (o.emas[k]) fillCloud(ctx, b.ema[k], b.cloud, from, to, x, y, pal.ema[k]);
    ctx.restore();
  }

  // The candles, in LuxBoom's volume colours (and the purple breakout candle) for every chart type, drawn
  // over the hidden stock candles. Prices come from the chart's own data, so Heikin Ashi draws its
  // averaged candles. Volume candles: each body is as wide as its volume compared with the biggest
  // volume (TradingView's volume candles: the time axis is stretched by volume, see equivolume.ts).
  // A line chart is drawn by KLineCharts itself (chartStyles), so no candles here.
  if (o.volumeCandles && ext.kind !== "line") {
    const breakoutBars = new Set(o.breakout ? b.breakouts.map((r) => r[0]) : []);
    const data = kLineDataList.length === c.close.length ? kLineDataList : null;
    const open = (i: number) => (data ? data[i].open : c.open[i]);
    const high = (i: number) => (data ? data[i].high : c.high[i]);
    const low = (i: number) => (data ? data[i].low : c.low[i]);
    const close = (i: number) => (data ? data[i].close : c.close[i]);
    const first = Math.max(from, 0);
    const end = Math.min(to, c.close.length);
    const plain = Math.max(1, barSpace.gapBar);
    // Volume candles: TradingView's stretched time axis (equivolume.ts) gives each candle a slot sized
    // by its volume; the body fills most of its slot, so candles never overlap.
    const slot = ext.kind === "volume" ? eqvSlotOf(xAxis) : () => null;
    for (let i = first; i < end; i++) {
      const up = close(i) >= open(i);
      // The forming (last) candle keeps moving after the page loaded: its up / down comes from its
      // current prices (the server's rule: close vs open, a doji vs the previous close), not the load.
      const k0 = b.volKey[i];
      const last = i === c.close.length - 1;
      const liveUp = c.close[i] > c.open[i] ? true : c.close[i] < c.open[i] ? false : c.close[i] >= (i > 0 ? c.close[i - 1] : c.close[i]);
      // Heikin Ashi: green or red by its own averaged candle, not the stock's (as on TradingView).
      const ha = ext.kind === "ha";
      const dirUp = ha ? up : last ? liveUp : up;
      const key = k0 && (last || ha) ? k0[0] + (dirUp ? "u" : "d") : k0;
      const color = breakoutBars.has(i) ? pal.purple : key ? pal.vol[key] : dirUp ? pal.vol.Nu : pal.vol.Nd;
      const s = slot(i);
      const body = s === null ? plain : Math.max(1, s * EQV_BODY);
      const cx = Math.round(x(i));
      ctx.fillStyle = color;
      if (ext.kind === "bars") {
        // A stick from high to low, the open a tick on its left, the close a tick on its right.
        const t = Math.max(1, Math.round(plain * 0.26));
        const arm = Math.max(1, Math.round((plain - t) / 2));
        const left = Math.round(cx - t / 2);
        const tick = (v: number) => Math.round(Math.min(Math.max(y(v) - t / 2, y(high(i))), Math.max(y(high(i)), y(low(i)) - t)));
        ctx.fillRect(left, y(high(i)), t, Math.max(t, y(low(i)) - y(high(i))));
        ctx.fillRect(left - arm, tick(open(i)), arm, t);
        ctx.fillRect(left + t, tick(close(i)), arm, t);
        continue;
      }
      ctx.fillRect(cx - 0.5, y(high(i)), 1, Math.max(1, y(low(i)) - y(high(i))));
      const top = y(Math.max(open(i), close(i)));
      const bottom = y(Math.min(open(i), close(i)));
      ctx.fillRect(Math.round(cx - body / 2), top, Math.max(1, Math.round(body)), Math.max(1, bottom - top));
    }
  }

  // EMAs: plain solid lines (a dash left set by an earlier drawing made them look dotted).
  ctx.setLineDash([]);
  b.ema.forEach((s, k) => {
    if (o.emas[k]) strokeSeries(ctx, s, from, to, x, y, pal.ema[k], lw(ext, `ema${k}`));
  });

  const ms = markScale(o.markSize);
  // Signal lines: the latest Green Dot's high and Red Dot's low, extended right.
  if (o.signals) {
    for (const [lineAt, color, id, lineOn] of [[b.greenLine, pal.greenLine, "greenLine", o.greenLine], [b.redLine, pal.redLine, "redLine", o.redLine]] as const) {
      if (!lineAt || !lineOn) continue;
      ctx.lineWidth = lw(ext, id);
      const yy = Math.round(y(lineAt.price)) + 0.5;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(x(lineAt.index), yy);
      ctx.lineTo(bounding.width, yy);
      ctx.stroke();
    }
    // A fixed gap from the candle, like TradingView's "below bar" / "above bar" marks.
    const r = (compact ? 3.4 : 4.2) * ms;
    const gap = compact ? 4 : 5;
    for (const [i, dark] of b.greenDots) if (inView(i)) dot(ctx, x(i), y(c.low[i]) + gap + reserve(i, true, 2 * r + gap) + r, r, dark ? pal.greenDark : pal.greenLight);
    for (const [i, dark] of b.redDots) if (inView(i)) dot(ctx, x(i), y(c.high[i]) - gap - reserve(i, false, 2 * r + gap) - r, r, dark ? pal.redDark : pal.redLight);
  }

  // Momentum ▲: small and light above the candle (above a Red Dot on the same candle).
  if (o.momentum && b.momentum) {
    const gap = compact ? 4 : 5;
    const s = (compact ? 3.5 : 4) * ms;
    ctx.fillStyle = pal.momentum;
    for (const i of b.momentum) {
      if (!inView(i)) continue;
      const base = y(c.high[i]) - gap - reserve(i, false, 2 * s + gap);
      drawMarkShape(ctx, o.momentumShape ?? "triangle", x(i), base, s);
    }
  }

  // Breakout marker: ◆ under the latest breakout candle (the indicator shows the last one).
  if (o.breakout && b.breakouts.length) {
    const [i] = b.breakouts[b.breakouts.length - 1];
    if (inView(i)) {
      // ◆ the same gap below the candle as the Green Dots (below the dot if both are on this candle).
      const d = (compact ? 5 : 6.5) * ms;
      const gap = compact ? 4 : 5;
      const cx = x(i);
      const cy = y(c.low[i]) + gap + reserve(i, true, 2 * d + gap) + d;
      ctx.fillStyle = pal.purple;
      ctx.beginPath();
      ctx.moveTo(cx, cy - d);
      ctx.lineTo(cx + d, cy);
      ctx.lineTo(cx, cy + d);
      ctx.lineTo(cx - d, cy);
      ctx.closePath();
      ctx.fill();
    }
  }

  // A / Y / Q volume records: a letter above the candle (latest 100).
  if (o.ayq) {
    ctx.font = `600 ${compact ? 10 : 12}px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    // Same fixed gap above the candle as the Red Dots; above the dot when both are on this candle.
    const gap = compact ? 4 : 5;
    const fs = compact ? 10 : 12;
    for (const [i, letter, up] of b.ayq.slice(-100)) {
      if (!inView(i)) continue;
      ctx.fillStyle = up ? pal.ayqUp : pal.ayqDown;
      ctx.fillText(letter, x(i), y(c.high[i]) - gap - reserve(i, false, fs + gap));
    }
  }

  // The info table is its own layer (LUXTABLE), drawn above every other indicator.
  return true;
}

/** LuxBoom's info table on its own layer (LUXTABLE, zLevel above the other indicators): its solid
 *  background is never drawn over by Price action, Anchored VWAP or candle-pattern marks. */
function drawInfoTable({ ctx, indicator, bounding }: IndicatorDrawParams): boolean {
  const ext = indicator.extendData as Extend | undefined;
  if (!ext) return true;
  const { p, pal, boom: o, compact } = ext;
  if (o.table) {
    const info = p.info;
    const cells: Cell[] = [];
    if (o.tableRows.adr && info.adr !== null) cells.push({ label: "ADR", value: pct(info.adr), color: adrColor(info.adr, pal) });
    if (o.tableRows.rsi && info.rsi !== null) cells.push({ label: "RSI", value: info.rsi.toFixed(2), color: rsiColor(info.rsi, pal) });
    if (o.tableRows.from52 && info.fromHigh52 !== null) cells.push({ label: "52W High", value: pct(info.fromHigh52), color: pal.neutral });
    if (o.tableRows.high52 && info.high52 !== null)
      cells.push({ label: "52W High", value: `${ext.p.exchange === "MKT" ? "$" : "₹"}${info.high52.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`, color: pal.neutral });
    if (o.tableRows.ema10 && info.ema10Dist !== null)
      cells.push({ label: "From EMA 10 –", value: pct(info.ema10Dist), color: info.ema10Dist >= 0 ? pal.bull : pal.bear });
    const rows = oneRow(cells);
    if (rows.length) drawTable(ctx, rows, compact ? "top-left" : "top-right", bounding.width, bounding.height, pal, tableSize(compact), 0, compact);
  }
  return true;
}

// ── LuxRS (own pane) ─────────────────────────────────────────────────────────

function rsColor(t: Num, pal: Palette) {
  if (t === null) return pal.rsNeutral;
  if (t > 30) return pal.rsStrongBull;
  if (t > 10) return pal.rsWeakBull;
  if (t < -30) return pal.rsStrongBear;
  if (t < -10) return pal.rsWeakBear;
  return pal.rsNeutral;
}

/** A Trend and a Momentum Score in a table: LuxRS's, or DVRS's own. */
function scoreCells(t: { ts: Num; ms: Num }, pal: Palette): Cell[] {
  const tone = (v: Num) => (v === null ? pal.neutral : v > 10 ? pal.bull : v < -10 ? pal.bear : pal.neutral);
  const sym = (v: Num) => (v === null ? "" : v > 30 ? "▲▲ " : v > 10 ? "▲ " : v < -30 ? "▼▼ " : v < -10 ? "▼ " : "● ");
  const one = (v: Num) => (v === null ? "—" : v.toFixed(1));
  return [
    { label: "TS", value: `${sym(t.ts)}${one(t.ts)}`, color: tone(t.ts) },
    { label: "MS", value: one(t.ms), color: tone(t.ms) },
  ];
}

function drawRs({ ctx, indicator, visibleRange, bounding, barSpace, xAxis, yAxis }: IndicatorDrawParams): boolean {
  const ext = indicator.extendData as Extend | undefined;
  const r = ext?.p.rs;
  if (!ext || !r) return true;
  const { pal, compact } = ext;
  const { from, to } = visibleRange;
  const x = (i: number) => xAxis.convertToPixel(i);
  const y = (v: number) => yAxis.convertToPixel(v);
  const end = Math.min(to, r.rs.length);
  // A stock listed less than a year ago has no RS line yet (it compares the price with its 52-week
  // high, as the scanner does): say so instead of an empty panel.
  if (!r.rs.some((v) => v !== null)) {
    ctx.font = `${ext.compact ? 12 : 13}px ${FONT}`;
    ctx.fillStyle = pal.muted;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("LuxRS starts after 20 trading days", bounding.width / 2, bounding.height / 2 + 10);
  }

  // Trend background: above 20 bullish, below −20 bearish.
  fillColumns(
    ctx,
    Math.max(from - 1, 0),
    end,
    (i) => {
      const t = r.trend[i];
      return t === null ? null : t > 20 ? pal.bgBull : t < -20 ? pal.bgBear : pal.bgNeutral;
    },
    x,
    barSpace.halfBar,
    bounding.height,
  );

  // Cloud between the fast EMA and slow SMA of the RS line.
  for (let i = Math.max(from, 1); i < Math.min(to + 1, r.rs.length); i++) {
    const f0 = r.fast[i - 1], f1 = r.fast[i], s0 = r.slow[i - 1], s1 = r.slow[i];
    if (f0 === null || f1 === null || s0 === null || s1 === null) continue;
    ctx.fillStyle = f1 >= s1 ? pal.cloudUp : pal.cloudDown;
    ctx.beginPath();
    ctx.moveTo(x(i - 1), y(f0));
    ctx.lineTo(x(i), y(f1));
    ctx.lineTo(x(i), y(s1));
    ctx.lineTo(x(i - 1), y(s0));
    ctx.closePath();
    ctx.fill();
  }
  strokeSeries(ctx, r.fast, from, to, x, y, pal.rsFast, lw(ext, "rsFast"));
  strokeSeries(ctx, r.slow, from, to, x, y, pal.rsSlow, lw(ext, "rsSlow"));
  strokeSeries(ctx, r.rs, from, to, x, y, (i) => rsColor(r.trend[i], pal), lw(ext, "rs"));

  const inView = (i: number) => i >= from - 1 && i <= to;
  // The two RS marks: size 1–4 from the settings (default 2, a little bigger than before).
  const markR = (id: string, base: number) => (base + 0.8 * ((ext.styles.widths[id] ?? 2) - 1)) * (compact ? 0.8 : 1);
  // The bigger "before price" ring first, the small new-high dot on top of it.
  for (const i of r.beforePrice) if (inView(i) && r.rs[i] !== null) dot(ctx, x(i), y(r.rs[i]!), markR("rsBefore", 7.5), pal.rsBefore);
  for (const i of r.newHigh) if (inView(i) && r.rs[i] !== null) dot(ctx, x(i), y(r.rs[i]!), markR("rsNewHigh", 3), pal.rsNewHigh);
  for (const i of r.bullCross) if (inView(i)) dot(ctx, x(i), bounding.height - 5, 2.6, pal.crossBull);
  for (const i of r.bearCross) if (inView(i)) dot(ctx, x(i), bounding.height - 5, 2.6, pal.crossBear);

  // Table: TS, MS, market vs stock change, RS new high, RS new high before price.
  const t = r.table;
  const ms = t.stock === null || t.market === null ? pal.neutral : t.stock - t.market > 0 ? pal.bull : t.stock - t.market < 0 ? pal.bear : pal.neutral;
  const cells: Cell[] = [
    ...scoreCells(t, pal),
    { label: "M/S", value: `${pct(t.market)} / ${pct(t.stock)}`, color: ms },
    { label: "RS NH", value: t.newHigh ? "✓" : "—", color: t.newHigh ? pal.bull : pal.neutral },
    { label: "RS > P", value: t.beforePrice ? "✓" : "—", color: t.beforePrice ? pal.bull : pal.neutral },
  ];
  // Below the table: the lines, plus the biggest round mark drawn on them (a mark sits centred on the line).
  const markRoom = Math.max(markR("rsNewHigh", 3), markR("rsBefore", 7.5));
  needRoom("LUXRS", drawTable(ctx, oneRow(cells), compact ? "top-left" : "top-right", bounding.width, bounding.height, pal, tableSize(compact), 0, compact) + markRoom + 10);
  return true;
}

// ── DVRS (own pane) ──────────────────────────────────────────────────────────

/** The plain RS line, green above its average and red below, with its crosses and new highs. */
function drawDvrs({ ctx, indicator, visibleRange, bounding, barSpace, xAxis, yAxis }: IndicatorDrawParams): boolean {
  const ext = indicator.extendData as Extend | undefined;
  const d = ext?.p.dvrs;
  if (!ext || !d) return true;
  const { pal, compact } = ext;
  const { from, to } = visibleRange;
  const x = (i: number) => xAxis.convertToPixel(i);
  const y = (v: number) => yAxis.convertToPixel(v);
  const { rs, avg } = d;
  const show = ext.boom;
  const inView = (i: number) => i >= from - 1 && i <= to;
  // Background: DVRS's own reading of its line (lib/chart/dvrs.ts), not LuxRS's.
  const { bg } = d;
  if (show.dvrsBg && bg) {
    const tint: Record<string, string> = { g: pal.dvrsBgBull, r: pal.dvrsBgBear, n: pal.dvrsBgNeutral };
    fillColumns(ctx, Math.max(from - 1, 0), Math.min(to, bg.length), (i) => tint[bg[i]] ?? null, x, barSpace.halfBar, bounding.height);
  }
  // Filled between the line and its average, split where they cross.
  const piece = (up: boolean, pts: [number, number][]) => {
    ctx.fillStyle = up ? pal.dvrsAbove : pal.dvrsBelow;
    ctx.beginPath();
    pts.forEach(([px, py], k) => (k ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.closePath();
    ctx.fill();
  };
  if (show.dvrsAvgOn) for (let i = Math.max(from, 1); i < Math.min(to + 1, rs.length); i++) {
    const a0 = rs[i - 1], a1 = rs[i], b0 = avg[i - 1], b1 = avg[i];
    if (a0 === null || a1 === null || b0 === null || b1 === null) continue;
    const d0 = a0 - b0, d1 = a1 - b1;
    const x0 = x(i - 1), x1 = x(i);
    if (d0 * d1 >= 0) piece(d0 + d1 >= 0, [[x0, y(a0)], [x1, y(a1)], [x1, y(b1)], [x0, y(b0)]]);
    else {
      const t = d0 / (d0 - d1);
      const mid: [number, number] = [x0 + (x1 - x0) * t, y(a0 + (a1 - a0) * t)];
      piece(d0 > 0, [[x0, y(a0)], mid, [x0, y(b0)]]);
      piece(d1 > 0, [mid, [x1, y(a1)], [x1, y(b1)]]);
    }
  }
  const strong = (i: number) => rs[i] === null || avg[i] === null || rs[i]! >= avg[i]!;
  if (show.dvrsAvgOn) strokeSeries(ctx, avg, from, to, x, y, pal.dvrsAvg, lw(ext, "dvrsAvg"));
  strokeSeries(ctx, rs, from, to, x, y, (i) => (strong(i) ? pal.dvrsLine : pal.dvrsWeak), lw(ext, "dvrsLine"));

  // Crosses: ▲ under the line when it goes above its average, ▼ over it when it goes below.
  const arrow = (i: number, up: boolean) => {
    const v = rs[i];
    if (!inView(i) || v === null) return;
    const s = compact ? 3 : 3.5;
    const tip = y(v) + (up ? 6 : -6);
    ctx.fillStyle = up ? pal.dvrsUp : pal.dvrsDown;
    ctx.beginPath();
    ctx.moveTo(x(i), tip);
    ctx.lineTo(x(i) - s, tip + (up ? 1 : -1) * s * 1.7);
    ctx.lineTo(x(i) + s, tip + (up ? 1 : -1) * s * 1.7);
    ctx.closePath();
    ctx.fill();
  };
  if (show.dvrsCross) {
    for (const i of d.up) arrow(i, true);
    for (const i of d.down) arrow(i, false);
  }

  // The same two dots as LuxRS: the big soft "before price" one first, the small new-high dot on top of it.
  const markR = (id: string, base: number) => (base + 0.8 * ((ext.styles.widths[id] ?? 2) - 1)) * (compact ? 0.8 : 1);
  if (show.dvrsBefore) for (const i of d.beforePrice) if (inView(i) && rs[i] !== null) dot(ctx, x(i), y(rs[i]!), markR("dvrsBefore", 7.5), pal.dvrsBefore);
  if (show.dvrsNewHigh) for (const i of d.newHigh) if (inView(i) && rs[i] !== null) dot(ctx, x(i), y(rs[i]!), markR("dvrsNewHigh", 3), pal.dvrsNewHigh);

  // The latest value: a ring, with the RS Rating beside it.
  const last = rs.length - 1;
  const ring = compact ? 8 : 10;
  if (inView(last) && rs[last] !== null) {
    const color = strong(last) ? pal.dvrsLine : pal.dvrsWeak;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    ctx.arc(x(last), y(rs[last]!), ring, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    if (d.rating !== null) {
      ctx.font = `700 ${compact ? 10 : 11}px ${FONT}`;
      ctx.fillStyle = color;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(String(d.rating), x(last) + ring + 4, y(rs[last]!));
    }
  }

  // The RS Ratings over 1 to 12 months; just the one rating until a scan has stored them.
  let room = 0;
  const tone = (r: Num) => (r === null ? pal.neutral : r >= 70 ? pal.bull : r < 30 ? pal.bear : pal.neutral);
  const cells: Cell[] = d.ratings
    ? d.ratings.map((r, k) => ({ label: ["1M", "3M", "6M", "9M", "12M"][k], value: r === null ? "—" : String(r), color: tone(r) }))
    : d.rating !== null
      ? [{ label: "RS Rating", value: String(d.rating), color: tone(d.rating) }]
      : [];
  if (show.dvrsScores && d.ts !== undefined) cells.unshift(...scoreCells({ ts: d.ts, ms: d.ms ?? null }, pal));
  if (cells.length) room = drawTable(ctx, oneRow(cells), compact ? "top-left" : "top-right", bounding.width, bounding.height, pal, tableSize(compact), 0, compact);
  // The chart takes a panel's gap as a share of its lines' own height (plus 10% below), so a short panel gets
  // less than it asked for: ask for enough that the ring and dots clear the table. Never over half the panel.
  const clear = Math.min(room + ring + 6, bounding.height / 2);
  needRoom("LUXDVRS", (clear * 1.1) / (1 - clear / bounding.height));
  return true;
}

// ── LuxVol (own pane) ────────────────────────────────────────────────────────

const short = (v: number) =>
  v >= 1e9 ? `${(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}K` : `${Math.round(v)}`;

function drawVol({ ctx, indicator, visibleRange, bounding, barSpace, xAxis, yAxis }: IndicatorDrawParams): boolean {
  const ext = indicator.extendData as Extend | undefined;
  if (!ext) return true;
  const { p, pal, compact } = ext;
  const v = p.vol;
  const { from, to } = visibleRange;
  const x = (i: number) => xAxis.convertToPixel(i);
  const y = (val: number) => yAxis.convertToPixel(val);
  const vol = p.candles.volume;
  const colors: Record<string, string> = { u: pal.volUp, d: pal.volDown, l: pal.volLow, p: pal.volPocket, y: pal.volDry, w: pal.volLowest };
  // The bars stand on the panel's floor (on a log scale 0 is off the bottom).
  const zero = y(0);
  const base = Number.isFinite(zero) ? Math.min(zero, bounding.height) : bounding.height;
  const plain = Math.max(1, barSpace.gapBar);
  // With volume candles each bar is as wide as its candle (the time axis is stretched by volume).
  const slot = ext.kind === "volume" ? eqvSlotOf(xAxis) : () => null;
  for (let i = Math.max(from, 0); i < Math.min(to, vol.length); i++) {
    if (!Number.isFinite(vol[i])) continue;
    const s = slot(i);
    const w = s === null ? plain : Math.max(1, s * EQV_BODY);
    ctx.fillStyle = colors[v.color[i]] ?? pal.volLow;
    const top = y(Math.max(1, vol[i]));
    ctx.fillRect(Math.round(x(i) - w / 2), top, Math.round(w), Math.max(1, base - top));
  }
  strokeSeries(ctx, v.sma, from, to, x, y, pal.volSma, lw(ext, "volSma"));

  const inView = (i: number) => i >= from && i < to;
  ctx.font = `${compact ? 8 : 9}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  for (const [i, label] of v.high.slice(-500)) {
    if (!inView(i)) continue;
    ctx.fillStyle = colors[v.color[i]] ?? pal.volUp;
    ctx.fillText(`${label} ${short(vol[i])}`, x(i), y(vol[i]) - 2);
  }
  for (const [i, label] of v.low.slice(-500)) {
    if (!inView(i)) continue;
    ctx.fillStyle = pal.volLowest;
    ctx.fillText(label, x(i), y(vol[i]) - 2);
  }

  const s = v.stats;
  const tUp = s.turnoverChange !== null && s.turnoverChange >= 10;
  const tDown = s.turnoverChange !== null && s.turnoverChange <= -10;
  const rv = s.rvol ?? 0;
  const ud = s.udRatio;
  const cells: Cell[] = [
    {
      label: "Avg₹Vol",
      value: `${tUp ? "▲ " : tDown ? "▼ " : ""}${s.turnoverCr === null ? "—" : s.turnoverCr.toLocaleString("en-IN", { maximumFractionDigits: 1 })} Cr`,
      color: tUp ? pal.bull : tDown ? pal.bear : pal.neutral,
    },
    {
      label: "RVOL",
      value: `${rv >= 2.5 ? "▲▲ " : rv >= 1.5 ? "▲ " : s.dry ? "▼ " : ""}${s.rvol === null ? "—" : s.rvol.toFixed(1)}x`,
      color: rv >= 2.5 ? pal.tblBlue : rv >= 1.5 ? pal.bull : s.dry ? pal.tblOrange : pal.neutral,
    },
    {
      label: "U/D",
      value: `${ud === null ? "" : ud >= 1.2 ? "▲ " : ud <= 0.8 ? "▼ " : ""}${ud === null ? "—" : ud.toFixed(2)}`,
      color: ud === null ? pal.neutral : ud >= 1.2 ? pal.bull : ud <= 0.8 ? pal.bear : pal.neutral,
    },
  ];
  const tb = drawTable(ctx, oneRow(p.exchange === "MKT" ? cells.slice(1) : cells), compact ? "top-left" : "top-right", bounding.width, bounding.height, pal, tableSize(compact));
  // The labels above the tallest bars (about 12 px) sit under the table too.
  needRoom("LUXVOL", tb + 24);
  return true;
}

function drawCp(ctx: CanvasRenderingContext2D, ext: Extend, from: number, to: number, x: Px, y: Px, gap: number) {
  marksPass("cp");
  const { p, pal, boom: o, compact } = ext;
  const cp = p.cp;
  const n = p.candles.close.length;
  const first = o.cpLast > 0 ? n - o.cpLast : 0;
  const { high, low } = p.candles;
  const show = (i: number, bull: boolean, inCtx: boolean, tiny: boolean) =>
    i >= first && i >= from - 1 && i <= to && (bull || o.cpBoth) && (!o.cpContext || inCtx) && (!o.cpTiny || !tiny);
  const size = compact ? 9 : 10;
  ctx.font = `700 ${size}px ${FONT}`;
  ctx.textAlign = "center";
  // Each mark takes the next free place beside its candle (after LuxBoom's dots and ◆, or another mark).
  const mark = (i: number, bull: boolean, label: string, color: string) => {
    const step = size + 10;
    const off = reserve(i, bull, step);
    const cx = x(i);
    const base = bull ? y(low[i]) + 6 + off : y(high[i]) - 6 - off;
    ctx.fillStyle = color;
    ctx.beginPath();
    if (bull) {
      ctx.moveTo(cx, base);
      ctx.lineTo(cx - 4, base + 6);
      ctx.lineTo(cx + 4, base + 6);
    } else {
      ctx.moveTo(cx, base);
      ctx.lineTo(cx - 4, base - 6);
      ctx.lineTo(cx + 4, base - 6);
    }
    ctx.closePath();
    ctx.fill();
    ctx.textBaseline = bull ? "top" : "bottom";
    ctx.fillText(label, cx, bull ? base + 7 : base - 7);
  };
  if (o.cpInside) {
    for (const [m, last, brk, up, rising] of cp.inside) {
      const end = Math.max(last, m);
      if (end < first || m > to || end < from - 1) continue;
      // Bullish only: inside bars in an uptrend (compression before the next leg up).
      // ...and only active (not yet broken) or successful (broken upward): a break down removes it.
      if (!o.cpBoth && (!rising || (brk >= 0 && !up))) continue;
      const w = Math.max(gap, 3);
      const left = x(m) - w / 2 - 1;
      const right = x(end) + w / 2 + 1;
      const top = y(high[m]);
      const bottom = y(low[m]);
      ctx.fillStyle = pal.cpInsideFill;
      ctx.fillRect(left, top, right - left, bottom - top);
      ctx.strokeStyle = pal.cpInside;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 2]);
      ctx.strokeRect(Math.round(left) + 0.5, Math.round(top) + 0.5, Math.round(right - left), Math.round(bottom - top));
      ctx.setLineDash([]);
      ctx.fillStyle = pal.cpInside;
      ctx.textBaseline = "bottom";
      // Above the box, after any mark already over that candle (an A / Y / Q, a Red Dot…).
      let above = 0;
      for (let k = m; k <= end; k++) above = Math.max(above, (stacked.get(`${k}a`) ?? 0) - Math.max(0, y(high[k]) - top));
      for (let k = m; k <= end; k++) reserve(k, false, 0);
      ctx.fillText("IB", (left + right) / 2, top - 3 - above);
      if (o.cpBreak && brk >= 0 && brk >= first && (up || o.cpBoth)) mark(brk, up, up ? "IB↑" : "IB↓", pal.cpInside);
    }
  }
  // Double bottom: a thin W through the two lows and the neckline, the neckline dashed, "DB" where
  // price closes above it, and a faint target (the pattern's height above the neckline). Lighter
  // while it waits for its breakout.
  const doubles = [
    ...(o.cpDouble && cp.double ? cp.double.map((d) => [d, true] as const) : []),
    ...(o.cpDoubleTop && cp.doubleTop ? cp.doubleTop.map((d) => [d, false] as const) : []),
  ];
  for (const [[i1, i2, nb, neck, brk], bottom] of doubles) {
    const end = brk >= 0 ? brk : n - 1;
    if (end < first || i1 > to || end < from - 1) continue;
    // Bottom: the lows and the high between; top: the highs and the low between.
    const at = (i: number) => (bottom ? low[i] : high[i]);
    const edge = bottom ? Math.min(low[i1], low[i2]) : Math.max(high[i1], high[i2]);
    const color = bottom ? pal.cpDouble : pal.cpDoubleTop;
    ctx.save();
    ctx.globalAlpha = brk >= 0 ? 1 : 0.55;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x(i1), y(at(i1)));
    ctx.lineTo(x(nb), y(neck));
    ctx.lineTo(x(i2), y(at(i2)));
    ctx.lineTo(x(brk >= 0 ? brk : i2 + Math.max(1, Math.round((i2 - i1) / 2))), y(brk >= 0 ? p.candles.close[brk] : neck));
    ctx.stroke();
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x(i1), y(neck));
    ctx.lineTo(x(Math.min(n - 1, end + 3)), y(neck));
    ctx.stroke();
    if (brk >= 0) {
      const target = neck + (neck - edge);
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.moveTo(x(brk), y(target));
      ctx.lineTo(x(Math.min(n - 1, brk + Math.max(5, Math.round((i2 - i1) / 2)))), y(target));
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.setLineDash([]);
    // The tag under the double bottom's lows, over the double top's highs (centred between the two).
    const label = bottom ? "DB" : "DT";
    const tw = ctx.measureText(label).width + 8;
    const mid = Math.round((i1 + i2) / 2);
    const off = reserve(mid, bottom, 22);
    const lx = x(mid) - tw / 2;
    const ly = bottom ? y(edge) + 14 + off : y(edge) - 14 - off;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(lx, ly - 7, tw, 14, 3);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.textBaseline = "middle";
    ctx.fillText(label, lx + tw / 2, ly + 0.5);
    ctx.restore();
  }
  // VCP, drawn like a pencil sketch on the chart: the contractions (high → low → high…), each pullback's
  // depth under its low, the pivot dashed, "VCP 3T" over the base's left high, and the breakout (with its
  // volume when it came on strong volume). Lighter while it is still forming.
  if (o.cpVcp && cp.vcp) {
    for (const v of cp.vcp) {
      const startBar = v.pts[0][0];
      const end = v.brk >= 0 ? v.brk : n - 1;
      // VCPs are rare and span many bars: shown whatever "On the last" is set to.
      if (startBar > to || end < from - 1) continue;
      const color = pal.cpVcp;
      ctx.save();
      ctx.globalAlpha = v.brk >= 0 ? 0.95 : 0.6;
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 1.6;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      // A slight hand-drawn wobble (fixed per point, so it doesn't shimmer while scrolling).
      const wob = (k: number) => Math.sin(k * 12.9898) * 1.2;
      ctx.beginPath();
      v.pts.forEach(([b, price], k) => {
        const px = x(b) + wob(k);
        const py = y(price) + wob(k + 7);
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      // Each contraction's depth under its low.
      ctx.font = `600 ${compact ? 9 : 10}px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      let lastLabelBottom = -Infinity;
      v.depths.forEach((d, k) => {
        const [b, price] = v.pts[2 * k + 1];
        const ty = y(price) + 6 + reserve(b, true, 14);
        ctx.fillText(`${d < 10 ? d.toFixed(1) : Math.round(d)}%`, x(b), ty);
        lastLabelBottom = ty + 13;
      });
      // Pivot: dashed from where the last contraction began to the breakout (or on to today).
      ctx.setLineDash([5, 3]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x(v.pivotBar), y(v.pivot));
      ctx.lineTo(x(Math.min(n - 1, end + 2)), y(v.pivot));
      ctx.stroke();
      ctx.setLineDash([]);
      // "VCP 3T" over the left high ("VCP?" while forming).
      const tag = `VCP${v.brk >= 0 ? "" : "?"} ${v.depths.length}T`;
      ctx.font = `700 ${size}px ${FONT}`;
      const tw = ctx.measureText(tag).width + 10;
      const [b0, p0] = v.pts[0];
      const ty = y(p0) - 10 - reserve(b0, false, 20);
      ctx.beginPath();
      ctx.roundRect(x(b0) - tw / 2, ty - 8, tw, 16, 3);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.textBaseline = "middle";
      ctx.fillText(tag, x(b0), ty + 0.5);
      // The breakout: a mark under the candle, with the volume multiple when it was 1.4× or more.
      // Under the last depth label when the breakout comes within a few bars of it (never on top of it).
      if (v.brk >= 0) {
        const label = v.brkVol >= 1.4 ? `BO ${v.brkVol}×V` : "BO";
        const lastLowBar = v.pts[v.pts.length - 1][0];
        const near = v.brk - lastLowBar <= 4;
        const cx = x(v.brk);
        const base = Math.max(y(low[v.brk]) + 6 + reserve(v.brk, true, size + 10), near ? lastLabelBottom + 3 : -Infinity);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(cx, base);
        ctx.lineTo(cx - 4, base + 6);
        ctx.lineTo(cx + 4, base + 6);
        ctx.closePath();
        ctx.fill();
        ctx.font = `700 ${size}px ${FONT}`;
        ctx.textBaseline = "top";
        ctx.fillText(label, cx, base + 7);
      }
      ctx.restore();
    }
  }
  if (o.cpEngulf) for (const [i, bull, c, t] of cp.engulf) if (show(i, bull, c, t)) mark(i, bull, "E", bull ? pal.cpEngulf : pal.cpEngulfBear);
  if (o.cpHammer) for (const [i, bull, c, t] of cp.hammer) if (show(i, bull, c, t)) mark(i, bull, bull ? "H" : "S", bull ? pal.cpHammer : pal.cpHammerBear);
}

/** TTM Squeeze: momentum columns from 0, and the squeeze dots along the 0 line. */
function drawSqz({ ctx, indicator, visibleRange, barSpace, xAxis, yAxis }: IndicatorDrawParams): boolean {
  const ext = indicator.extendData as Extend | undefined;
  if (!ext) return true;
  const s = ext.sqz ?? ext.p.sqz;
  if (!s) return true;
  const { pal, compact } = ext;
  const x = (i: number) => xAxis.convertToPixel(i);
  const zero = yAxis.convertToPixel(0);
  const colCol: Record<string, string> = { a: pal.sqzUp, b: pal.sqzUpFall, r: pal.sqzDown, y: pal.sqzDownRise };
  const dotCol: Record<string, string> = { o: pal.sqzHigh, r: pal.sqzMid, k: pal.sqzLow, g: pal.sqzNone };
  const w = Math.max(1, barSpace.gapBar);
  const slot = ext.kind === "volume" ? eqvSlotOf(xAxis) : () => null;
  const from = Math.max(visibleRange.from, 0);
  const to = Math.min(visibleRange.to, s.mom.length);
  for (let i = from; i < to; i++) {
    const v = s.mom[i];
    if (v === null || v === undefined) continue;
    const sl = slot(i);
    const bw = sl === null ? w : Math.max(1, sl * EQV_BODY);
    const yv = yAxis.convertToPixel(v);
    ctx.fillStyle = colCol[s.col[i]] ?? pal.sqzUp;
    ctx.fillRect(Math.round(x(i) - bw / 2), Math.min(yv, zero), Math.max(1, Math.round(bw)), Math.max(1, Math.abs(zero - yv)));
  }
  const r = Math.max(1.5, Math.min(compact ? 2.5 : 3, barSpace.bar * 0.35));
  for (let i = from; i < to; i++) {
    const c = dotCol[s.dot[i]];
    if (!c) continue;
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(x(i), zero, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return true;
}

function drawRsi({ ctx, indicator, visibleRange, bounding, xAxis, yAxis }: IndicatorDrawParams): boolean {
  const ext = indicator.extendData as Extend | undefined;
  if (!ext) return true;
  const { p, pal, compact } = ext;
  const { rsi: r, ma } = p.rsi;
  const { from, to } = visibleRange;
  const x = (i: number) => xAxis.convertToPixel(i);
  const y = (v: number) => yAxis.convertToPixel(v);
  const w = bounding.width;
  ctx.fillStyle = pal.rsiBand;
  ctx.fillRect(0, y(70), w, y(30) - y(70));
  ctx.strokeStyle = pal.rsiLevel;
  ctx.lineWidth = 1;
  for (const lvl of [70, 50, 30]) {
    ctx.setLineDash(lvl === 50 ? [1, 3] : [4, 3]);
    ctx.beginPath();
    ctx.moveTo(0, Math.round(y(lvl)) + 0.5);
    ctx.lineTo(w, Math.round(y(lvl)) + 0.5);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // Overbought / oversold: shade between the line and the level it crossed.
  for (const [lvl, above, color] of [[70, true, pal.rsiOver], [30, false, pal.rsiUnder]] as const) {
    ctx.save();
    ctx.beginPath();
    if (above) ctx.rect(0, 0, w, y(lvl));
    else ctx.rect(0, y(lvl), w, bounding.height - y(lvl));
    ctx.clip();
    ctx.fillStyle = color;
    ctx.beginPath();
    let open = false;
    let start = 0;
    let last = 0;
    const close = () => {
      if (!open) return;
      ctx.lineTo(last, y(lvl));
      ctx.lineTo(start, y(lvl));
      ctx.closePath();
      open = false;
    };
    for (let i = Math.max(from - 1, 0); i < Math.min(to + 1, r.length); i++) {
      const v = r[i];
      if (v === null) {
        close();
        continue;
      }
      if (!open) {
        ctx.moveTo(x(i), y(lvl));
        start = x(i);
        open = true;
      }
      ctx.lineTo(x(i), y(v));
      last = x(i);
    }
    close();
    ctx.fill();
    ctx.restore();
  }
  strokeSeries(ctx, ma, from, to, x, y, pal.rsiMa, lw(ext, "rsiMa"));
  strokeSeries(ctx, r, from, to, x, y, pal.rsiLine, lw(ext, "rsiLine"));
  let lastI = Math.min(to, r.length) - 1;
  while (lastI >= 0 && r[lastI] === null) lastI--;
  if (lastI >= 0) {
    const v = r[lastI] as number;
    const cells: Cell[] = [{ label: "RSI 14", value: v.toFixed(1), color: v >= 70 ? pal.bear : v <= 30 ? pal.bull : pal.rsiLine }];
    needRoom("LUXRSI", drawTable(ctx, oneRow(cells), compact ? "top-left" : "top-right", bounding.width, bounding.height, pal, tableSize(compact)) + 6);
  }
  return true;
}

/** Tight pivots over the candles: the latest lines the member asked for; the ones that are over, lighter. */
function drawTightLines({ ctx, indicator, visibleRange, xAxis, yAxis }: IndicatorDrawParams): boolean {
  const ext = indicator.extendData as Extend | undefined;
  const t = ext?.tight;
  if (!ext || !t?.data) return true;
  const last = ext.p.candles.close.length - 1;
  const width = lw(ext, "tpLine");
  ctx.save();
  ctx.strokeStyle = ctx.fillStyle = ext.pal.tpLine;
  ctx.lineWidth = width;
  ctx.lineCap = t.is.dash === "dotted" ? "round" : "butt";
  ctx.setLineDash(t.is.dash === "dashed" ? [7, 5] : t.is.dash === "dotted" ? [0.1, width + 3.5] : []);
  ctx.font = `600 ${ext.compact ? 10 : 11}px ${FONT}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  for (const [from, end, price] of t.is.show ? t.data.lines.slice(-t.is.show) : t.data.lines) {
    // One that still counts runs a little past the last candle.
    const to = end < 0 ? last + 4 : end;
    if (from > visibleRange.to || to < visibleRange.from) continue;
    const y = yAxis.convertToPixel(price);
    ctx.globalAlpha = end < 0 ? 1 : 0.6;
    ctx.beginPath();
    ctx.moveTo(xAxis.convertToPixel(from), y);
    ctx.lineTo(xAxis.convertToPixel(to), y);
    ctx.stroke();
    if (t.is.price) {
      ctx.globalAlpha = 1;
      const digits = price < 10 ? 4 : 2;
      ctx.fillText(price.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: digits }), xAxis.convertToPixel(from), y - width / 2 - 3);
    }
  }
  ctx.restore();
  return true;
}

/** The tightness panel: 0 the tightest of late, 100 the widest; the tight zone is shaded. */
function drawTightness({ ctx, indicator, visibleRange, bounding, xAxis, yAxis }: IndicatorDrawParams): boolean {
  const ext = indicator.extendData as Extend | undefined;
  const t = ext?.tight;
  if (!ext || !t?.data) return true;
  const { pal, compact } = ext;
  const { r } = t.data;
  const y = (v: number) => yAxis.convertToPixel(v);
  ctx.fillStyle = pal.tightZone;
  ctx.fillRect(0, y(t.is.level), bounding.width, y(0) - y(t.is.level));
  strokeSeries(ctx, r, visibleRange.from, visibleRange.to, (i) => xAxis.convertToPixel(i), y, pal.tightLine, lw(ext, "tightLine"));
  let at = Math.min(visibleRange.to, r.length) - 1;
  while (at >= 0 && r[at] === null) at--;
  if (at >= 0) {
    const v = r[at] as number;
    const cells: Cell[] = [{ label: "Tightness", value: `${Math.round(v)}${v <= t.is.level ? " · Tight" : ""}`, color: v <= t.is.level ? pal.tpLine : pal.tightLine }];
    needRoom("LUXTN", drawTable(ctx, oneRow(cells), compact ? "top-left" : "top-right", bounding.width, bounding.height, pal, tableSize(compact)) + 6);
  }
  return true;
}

// ── Registration ─────────────────────────────────────────────────────────────

const get = (ind: { extendData: unknown }) => ind.extendData as Extend | undefined;

let registered = false;

/**
 * KLineCharts never redraws a panel again once one of its drawings throws (its canvas waits forever for
 * a frame that already failed): the panel freezes while the others keep moving. So every LuxBoom drawing
 * is skipped on a panel with no room (a hidden panel while another is full screen) and can never throw.
 */
function safeDraw(name: string, draw: (p: IndicatorDrawParams) => boolean) {
  let told = false;
  return (p: IndicatorDrawParams): boolean => {
    if (!(p.bounding.width >= 2 && p.bounding.height >= 2)) return true;
    p.ctx.save();
    try {
      return draw(p);
    } catch (e) {
      if (!told) console.error(`${name} draw:`, e);
      told = true;
      return true;
    } finally {
      p.ctx.restore();
    }
  };
}

export function registerLuxIndicators() {
  if (registered) return;
  registered = true;
  registerStageIndicators();
  // Every indicator below goes through safeDraw.
  const registerIndicator = (t: Parameters<typeof registerKLineIndicator>[0]) =>
    registerKLineIndicator(t.draw ? { ...t, draw: safeDraw(t.name, t.draw as (p: IndicatorDrawParams) => boolean) } : t);

  registerIndicator({
    name: "LUXAURA",
    shortName: "LuxSuper",
    series: IndicatorSeries.Price,
    precision: 2,
    calcParams: [0],
    figures: [],
    calc: (data: KLineData[]) => data.map(() => ({})),
    draw: drawAura,
  });

  registerIndicator({
    name: "LUXCHAN",
    shortName: "Deviation channel",
    series: IndicatorSeries.Price,
    precision: 2,
    calcParams: [0],
    figures: [],
    // Nothing for the price scale: the candles set it, the channel may run past the panel's edge.
    calc: (data: KLineData[]) => data.map(() => ({})),
    draw: drawChan,
  });

  registerIndicator({
    name: "LUXBOOM",
    shortName: "LuxBoom",
    series: IndicatorSeries.Price,
    precision: 2,
    calcParams: [0],
    figures: [
      { key: "e10", title: "EMA 10: ", type: "line" },
      { key: "e20", title: "EMA 20: ", type: "line" },
      { key: "e50", title: "EMA 50: ", type: "line" },
      { key: "e200", title: "EMA 200: ", type: "line" },
    ],
    // No values for the price scale: it fits the candles, so they sit centred even when the EMA 200 or
    // the channel is far away (those lines are drawn by drawBoom and may run off the panel's edge).
    calc: (data: KLineData[]) => data.map(() => ({})),
    draw: drawBoom,
  });

  registerIndicator({
    name: "LUXTABLE",
    shortName: "LuxBoom table",
    series: IndicatorSeries.Price,
    precision: 2,
    calcParams: [0],
    figures: [],
    calc: (data: KLineData[]) => data.map(() => ({})),
    draw: drawInfoTable,
  });

  // Price action: its own indicator on the candles (on and off apart from LuxBoom).
  registerIndicator({
    name: "LUXPAC",
    shortName: "Price action",
    series: IndicatorSeries.Price,
    precision: 2,
    calcParams: [0],
    figures: [],
    calc: (data: KLineData[]) => data.map(() => ({})),
    draw: ({ ctx, indicator, bounding, xAxis, yAxis }: IndicatorDrawParams) => {
      const ext = indicator.extendData as Extend | undefined;
      if (!ext?.p.pac) return true;
      const x = (i: number) => xAxis.convertToPixel(i);
      const y = (v: number) => yAxis.convertToPixel(v);
      drawPacZones(ctx, ext.p.pac, ext.boom, ext.pal, x, y, bounding.width, ext.compact, ext.p.candles.close[ext.p.candles.close.length - 1]);
      drawPacLines(ctx, ext.p.pac, ext.boom, ext.pal, x, y, bounding.width, ext.compact);
      return true;
    },
  });

  // Anchored VWAP: its own indicator on the candles.
  registerIndicator({
    name: "LUXAVWAP",
    shortName: "Anchored VWAP",
    series: IndicatorSeries.Price,
    precision: 2,
    calcParams: [0],
    figures: [],
    calc: (data: KLineData[]) => data.map(() => ({})),
    draw: ({ ctx, indicator, bounding, visibleRange, xAxis, yAxis }: IndicatorDrawParams) => {
      const ext = indicator.extendData as Extend | undefined;
      if (!ext?.p.avwap) return true;
      const o = ext.boom;
      const x = (i: number) => xAxis.convertToPixel(i);
      const y = (v: number) => yAxis.convertToPixel(v);
      const show: Record<string, [boolean, string, string]> = {
        breakout: [o.avwapBreakout, ext.pal.avwapBreakout, "VWAP · Breakout"],
        dot: [o.avwapDot, ext.pal.avwapDot, "VWAP · Green Dot"],
        high: [o.avwapHigh, ext.pal.avwapHigh, "VWAP · Swing high"],
        low: [o.avwapLow, ext.pal.avwapLow, "VWAP · Swing low"],
      };
      const width = (id: string) => ext.styles.widths[id] ?? 1.5;
      for (const ln of ext.p.avwap) {
        const [on, color, name] = show[ln.kind];
        if (!on) continue;
        const start = Math.max(ln.from, visibleRange.from - 1);
        const end = Math.min(ln.from + ln.values.length - 1, visibleRange.to + 1);
        if (start > end) continue;
        ctx.strokeStyle = color;
        ctx.lineWidth = width(`avwap${ln.kind[0].toUpperCase()}${ln.kind.slice(1)}`);
        ctx.setLineDash([]);
        ctx.beginPath();
        for (let i = start; i <= end; i++) {
          const px = x(i);
          const py = y(ln.values[i - ln.from]);
          if (i === start) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        // The anchor: a small dot where the line starts.
        if (ln.from >= visibleRange.from && ln.from <= visibleRange.to) {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(x(ln.from), y(ln.values[0]), 3, 0, Math.PI * 2);
          ctx.fill();
        }
        // Its name and price at the right, level with the line's end.
        const last = ln.values[ln.values.length - 1];
        ctx.font = `500 ${ext.compact ? 9 : 10}px ${FONT}`;
        ctx.textAlign = "right";
        ctx.textBaseline = "bottom";
        ctx.fillStyle = color;
        ctx.fillText(`${name} ${last.toLocaleString("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`, bounding.width - 6, y(last) - 2);
      }
      return true;
    },
  });

  // Tight pivots: a line above each tight area, from its high to where the price left it.
  registerIndicator({
    name: "LUXTIGHT",
    shortName: "Tight pivots",
    series: IndicatorSeries.Price,
    precision: 2,
    calcParams: [0],
    figures: [],
    calc: (data: KLineData[]) => data.map(() => ({})),
    draw: drawTightLines,
  });

  // Candle patterns: E / H marks under (bullish) or over (bearish) the candle, and inside-bar boxes.
  registerIndicator({
    name: "LUXCP",
    shortName: "Candle patterns",
    series: IndicatorSeries.Price,
    precision: 2,
    calcParams: [0],
    figures: [],
    calc: (data: KLineData[]) => data.map(() => ({})),
    draw: ({ ctx, indicator, visibleRange, xAxis, yAxis, barSpace }: IndicatorDrawParams) => {
      const ext = indicator.extendData as Extend | undefined;
      if (!ext?.p.cp) return true;
      drawCp(ctx, ext, visibleRange.from, visibleRange.to, (i) => xAxis.convertToPixel(i), (v) => yAxis.convertToPixel(v), barSpace.gapBar);
      return true;
    },
  });

  registerIndicator({
    name: "LUXRS",
    shortName: "LuxRS",
    precision: 2,
    calcParams: [0],
    figures: [
      { key: "rs", title: "RS: ", type: "line" },
      { key: "fast", title: "EMA 10: ", type: "line" },
      { key: "slow", title: "SMA 50: ", type: "line" },
    ],
    calc: (data: KLineData[], ind) => {
      const r = get(ind)?.p.rs;
      return data.map((_, i) => ({ rs: r?.rs[i] ?? undefined, fast: r?.fast[i] ?? undefined, slow: r?.slow[i] ?? undefined }));
    },
    draw: drawRs,
  });

  registerIndicator({
    name: "LUXDVRS",
    shortName: "DVRS",
    precision: 2,
    calcParams: [0],
    figures: [
      { key: "rs", title: "RS: ", type: "line" },
      { key: "avg", title: "Average: ", type: "line" },
    ],
    calc: (data: KLineData[], ind) => {
      const d = get(ind)?.p.dvrs;
      return data.map((_, i) => ({ rs: d?.rs[i] ?? undefined, avg: d?.avg[i] ?? undefined }));
    },
    draw: drawDvrs,
  });

  registerIndicator({
    name: "LUXRSI",
    shortName: "RSI",
    precision: 2,
    minValue: 0,
    maxValue: 100,
    calcParams: [0],
    figures: [
      { key: "rsi", title: "RSI 14: ", type: "line" },
      { key: "ma", title: "MA 14: ", type: "line" },
    ],
    calc: (data: KLineData[], ind) => {
      const r = get(ind)?.p.rsi;
      return data.map((_, i) => ({ rsi: r?.rsi[i] ?? undefined, ma: r?.ma[i] ?? undefined }));
    },
    draw: drawRsi,
  });

  registerIndicator({
    name: "LUXTN",
    shortName: "Tightness",
    precision: 0,
    minValue: 0,
    maxValue: 100,
    calcParams: [0],
    figures: [{ key: "r", title: "Tightness: ", type: "line" }],
    calc: (data: KLineData[], ind) => {
      const t = get(ind)?.tight?.data;
      return data.map((_, i) => ({ r: t?.r[i] ?? undefined }));
    },
    draw: drawTightness,
  });

  registerIndicator({
    name: "LUXSQZ",
    shortName: "Squeeze",
    precision: 2,
    calcParams: [0],
    figures: [{ key: "mom", title: "MOM: ", type: "bar" }],
    calc: (data: KLineData[], ind) => {
      const ext = get(ind);
      const s = ext?.sqz ?? ext?.p.sqz;
      return data.map((_, i) => ({ mom: s?.mom[i] ?? undefined, zero: 0 }));
    },
    draw: drawSqz,
  });

  registerIndicator({
    name: "LUXVOL",
    shortName: "LuxVol",
    series: IndicatorSeries.Volume,
    precision: 0,
    shouldFormatBigNumber: true,
    minValue: 0,
    calcParams: [0],
    figures: [
      { key: "vol", title: "Vol: ", type: "line" },
      { key: "sma", title: "SMA 50: ", type: "line" },
    ],
    calc: (data: KLineData[], ind) => {
      const ext = get(ind);
      // At least 1, so the panel can go logarithmic (log of 0 has no place on a scale).
      return data.map((d, i) => ({ vol: Math.max(1, d.volume || 0), sma: ext?.p.vol.sma[i] ?? undefined }));
    },
    draw: drawVol,
  });
}

// ── Stage analysis ────────────────────────────────────────────────────────────────────────────────────

const STAGE_NAME = ["Not enough history", "Stage 1 · Basing", "Stage 2 · Advancing", "Stage 3 · Topping", "Stage 4 · Declining"];
const STAGE_NOTE = [
  "Needs more weekly history.",
  "Building a base after a decline.",
  "Uptrend: price above a rising 30-week average.",
  "Topping: the 30-week average has stopped rising.",
  "Downtrend: price below a falling 30-week average.",
];
const stageColor = (pal: Palette, s: number) => (s === 1 ? pal.stage1 : s === 2 ? pal.stage2 : s === 3 ? pal.stage3 : s === 4 ? pal.stage4 : pal.stageMaFlat);

/** Stage analysis, behind the candles: each bar tinted with its stage's colour. */
function drawStageBg({ ctx, indicator, visibleRange, bounding, xAxis }: IndicatorDrawParams): boolean {
  const ext = indicator.extendData as Extend | undefined;
  const st = ext?.p.stage;
  if (!ext || !st) return true;
  const x = (i: number) => xAxis.convertToPixel(i);
  const from = Math.max(0, visibleRange.from - 1);
  const to = Math.min(st.code.length, visibleRange.to + 1);
  const half = (x(1) - x(0)) / 2;
  fillColumns(ctx, from, to, (i) => {
    const s = Number(st.code[i]);
    return s ? stageColor(ext.pal, s).slice(0, 7) + ext.pal.stageBg : null;
  }, x, half, bounding.height);
  return true;
}

/** Stage analysis over the candles: the 30-week average, the Stage 1 / 3 box, stage-change labels and a small panel. */
function drawStage({ ctx, indicator, visibleRange, bounding, xAxis, yAxis, kLineDataList }: IndicatorDrawParams): boolean {
  const ext = indicator.extendData as Extend | undefined;
  const st = ext?.p.stage;
  if (!ext || !st) return true;
  const { pal, compact } = ext;
  const x = (i: number) => xAxis.convertToPixel(i);
  const y = (v: number) => yAxis.convertToPixel(v);
  const from = Math.max(0, visibleRange.from - 1);
  const to = Math.min(st.code.length - 1, visibleRange.to + 1);

  // The average, coloured by its direction (green rising, red falling, grey flat).
  ctx.setLineDash([]);
  ctx.lineWidth = lw(ext, "stageMa");
  ctx.lineJoin = "round";
  const dirColor = (d: string) => (d === "u" ? pal.stage2 : d === "d" ? pal.stage4 : pal.stageMaFlat);
  for (let i = Math.max(from, 1); i <= to; i++) {
    const a = st.ma[i - 1], b = st.ma[i];
    if (a == null || b == null) continue;
    ctx.strokeStyle = dirColor(st.dir[i]);
    ctx.beginPath();
    ctx.moveTo(x(i - 1), y(a));
    ctx.lineTo(x(i), y(b));
    ctx.stroke();
  }

  // The box: its stage's colour unless the member picked one; a gap wherever there is no box.
  const boxW = lw(ext, "stageBox");
  const own = ext.styles.colors.stageBox;
  for (const edge of [st.hi, st.lo]) {
    ctx.lineWidth = boxW;
    for (let i = Math.max(from, 1); i <= to; i++) {
      const a = edge[i - 1], b = edge[i];
      if (a == null || b == null) continue;
      ctx.strokeStyle = own ?? stageColor(pal, Number(st.code[i])).slice(0, 7) + "cc";
      ctx.beginPath();
      ctx.moveTo(x(i - 1), y(a));
      ctx.lineTo(x(i), y(b));
      ctx.stroke();
    }
  }

  // Stage changes: a small label under the candle for Stages 1 and 2, over it for 3 and 4.
  const fs = compact ? 10 : 11;
  ctx.font = `600 ${fs}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  // Inside Stage 2: continuation entries under the candle, the start of a late stretch over it.
  for (const [i, m] of st.marks ?? []) {
    if (i < from || i > to || !kLineDataList[i]) continue;
    const below = m === "C";
    const text = below ? "Continuation" : "Late Stage 2";
    const w = ctx.measureText(text).width + 10;
    const h = fs + 7;
    const cx = x(i);
    const anchor = below ? y(kLineDataList[i].low) + 6 : y(kLineDataList[i].high) - 6;
    const top = below ? anchor + 5 : anchor - 5 - h;
    ctx.fillStyle = below ? pal.stage2 : pal.stage3;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, top, w, h, 3);
    ctx.moveTo(cx - 4, below ? top : top + h);
    ctx.lineTo(cx, anchor);
    ctx.lineTo(cx + 4, below ? top : top + h);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#ffffff";
    ctx.fillText(text, cx, top + h / 2);
  }
  for (const [i, s, vb, weak] of st.changes) {
    if (i < from || i > to || !kLineDataList[i]) continue;
    const below = s === 1 || s === 2;
    const lines = [`Stage ${s}`, ...(vb ? ["Volume breakout"] : []), ...(s === 2 && weak ? ["Weak RS"] : [])];
    const w = Math.max(...lines.map((t) => ctx.measureText(t).width)) + 10;
    const h = lines.length * (fs + 3) + 5;
    const cx = x(i);
    const anchor = below ? y(kLineDataList[i].low) + 6 : y(kLineDataList[i].high) - 6;
    const top = below ? anchor + 5 : anchor - 5 - h;
    ctx.fillStyle = stageColor(pal, s);
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, top, w, h, 3);
    // The pointer towards the candle.
    ctx.moveTo(cx - 5, below ? top : top + h);
    ctx.lineTo(cx, anchor);
    ctx.lineTo(cx + 5, below ? top : top + h);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    lines.forEach((t, k) => ctx.fillText(t, cx, top + 3 + (fs + 3) * k + (fs + 3) / 2));
  }

  return true;
}

/** Stage analysis's panel (bottom left), above everything on the candles. */
function drawStageTable({ ctx, indicator, bounding }: IndicatorDrawParams): boolean {
  const ext = indicator.extendData as Extend | undefined;
  const st = ext?.p.stage;
  if (!ext || !st) return true;
  const { pal, compact } = ext;
  const fs = compact ? 10 : 11;
  ctx.textBaseline = "middle";
  // The panel (bottom left): the stage now and the numbers behind it. Phones show its first line only.
  const t = st.table;
  const pct = (v: number | null) => (v == null ? "–" : `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`);
  const price = (v: number) => v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const rows: [string, string, string?][] = compact
    ? []
    : [
        ["Weeks in stage", String(t.weeks)],
        ["30-week average slope (4 weeks)", pct(t.slope), t.slope == null ? undefined : t.slope > 0.75 ? pal.stage2 : t.slope < -0.75 ? pal.stage4 : undefined],
        ["Price vs average", pct(t.dist), t.dist == null ? undefined : t.dist >= 0 ? pal.stage2 : pal.stage4],
        ["Stage box (low – high)", t.boxLo == null || t.boxHi == null ? "–" : `${price(t.boxLo)} – ${price(t.boxHi)}`],
        ["Mansfield RS vs index", t.rs == null ? "–" : `${t.rs >= 0 ? "+" : ""}${t.rs.toFixed(2)}`, t.rs == null ? undefined : t.rs >= 0 ? pal.stage2 : pal.stage4],
        ["Weekly volume vs average", t.volRat == null ? "–" : `${t.volRat.toFixed(2)}×`],
        ["Index stage", t.index ? `Stage ${t.index}` : "–", t.index ? stageColor(pal, t.index) : undefined],
        ...(t.late ? ([["Caution", "Late Stage 2", pal.stage3]] as [string, string, string][]) : []),
        // Weinstein: a Stage 2 stock lagging the index is a weaker candidate.
        ...(t.rsWeak ? ([["Caution", "RS below the index", pal.stage3]] as [string, string, string][]) : []),
      ];
  const rowH = compact ? 18 : 19;
  ctx.font = `${fs}px ${FONT}`;
  const labelW = rows.length ? Math.max(...rows.map((r) => ctx.measureText(r[0]).width)) : 0;
  const valueW = rows.length ? Math.max(...rows.map((r) => ctx.measureText(r[1]).width)) : 0;
  ctx.font = `600 ${fs + 1}px ${FONT}`;
  const head = STAGE_NAME[t.stage] ?? STAGE_NAME[0];
  ctx.font = `${fs}px ${FONT}`;
  const note = compact ? "" : STAGE_NOTE[t.stage] ?? "";
  const width = Math.max(labelW + valueW + 30, ctx.measureText(note).width + 16, 150);
  const height = rowH + (note ? rowH : 0) + rows.length * rowH + 4;
  const left = 8;
  const top = bounding.height - height - 34; // above the earnings and split markers
  ctx.fillStyle = pal.stageMaFlat.slice(0, 7) === "#9598a1" ? "rgba(19,23,34,0.88)" : "rgba(255,255,255,0.9)";
  ctx.strokeStyle = "rgba(128,128,128,0.35)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(left, top, width, height, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = stageColor(pal, t.stage);
  ctx.beginPath();
  ctx.roundRect(left, top, width, rowH + 2, [4, 4, 0, 0]);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  ctx.font = `600 ${fs + 1}px ${FONT}`;
  ctx.fillText(head.toUpperCase(), left + 8, top + (rowH + 2) / 2);
  const ink = pal.stageMaFlat.slice(0, 7) === "#9598a1" ? "#d1d4dc" : "#131722";
  const soft = pal.stageMaFlat.slice(0, 7) === "#9598a1" ? "#9598a1" : "#6a6d78";
  let yy = top + rowH + 2 + rowH / 2;
  ctx.font = `${fs}px ${FONT}`;
  if (note) {
    ctx.fillStyle = ink;
    ctx.fillText(note, left + 8, yy);
    yy += rowH;
  }
  for (const [label, value, color] of rows) {
    ctx.textAlign = "left";
    ctx.fillStyle = soft;
    ctx.fillText(label, left + 8, yy);
    ctx.textAlign = "right";
    ctx.fillStyle = color ?? ink;
    ctx.fillText(value, left + width - 8, yy);
    yy += rowH;
  }
  return true;
}

export function registerStageIndicators() {
  for (const [name, draw] of [["LUXSTAGEBG", drawStageBg], ["LUXSTAGE", drawStage], ["LUXSTAGETABLE", drawStageTable]] as const) {
    registerKLineIndicator({
      name,
      shortName: "Stage analysis",
      series: IndicatorSeries.Price,
      precision: 2,
      calcParams: [0],
      figures: [],
      calc: (data: KLineData[]) => data.map(() => ({})),
      draw: safeDraw(name, draw as (p: IndicatorDrawParams) => boolean),
    });
  }
}
