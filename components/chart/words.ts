// Words on the chart: the Text tool's chip, and the words written on a line, a channel or inside a shape.
// One figure ("lbWords") draws them all, so they look the same everywhere; ChartApp's editor sits over
// the same place, from the same measurements.
import { registerFigure } from "klinecharts";
import { channelGap } from "./channel";
import { TV_FONT } from "./palette";
import type { DrawStyle, ToolId } from "./tools";

type Pt = { x: number; y: number };
export type Align = "left" | "center" | "right";
export type VAlign = "top" | "middle" | "bottom";

/** Drawings that can carry words. */
export const LINES = new Set<string>(["segment", "arrow", "rayLine", "horizontalStraightLine", "horizontalRayLine"]);
export const WORDS = new Set<string>([...LINES, "parallelStraightLine", "rect", "circle"]);
/** Lines at one price, with that price tagged on the scale. */
export const TAGGED = new Set<ToolId>(["horizontalStraightLine", "horizontalRayLine"]);

/** Space between the words and the edge of their chip. */
export const PAD_X = 9;
export const PAD_Y = 5;
const RADIUS = 6;
export const MIN_WRAP = 40;

let ctx2d: CanvasRenderingContext2D | null | undefined;
const measurer = () => (ctx2d === undefined ? (ctx2d = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d")) : ctx2d);

export const fontOf = (s: Pick<DrawStyle, "size" | "weight" | "italic">) => `${s.italic ? "italic " : ""}${s.weight ?? 400} ${s.size ?? 14}px ${TV_FONT}`;
/** Each line's height for text of this size (the editor uses the same). */
export const textLineHeight = (size: number) => Math.round(size * 1.3);

function widthOf(text: string, font: string, size: number): number {
  const c = measurer();
  if (!c) return text.length * size * 0.6;
  c.font = font;
  return c.measureText(text).width;
}

/**
 * How far below a line's top the chart must start the words so they sit exactly where the editor
 * (an HTML text box with the same line height) puts them: HTML centres the font's ascent + descent in
 * the line, the chart draws from the top of the em box. Without this, double-clicking a text to edit
 * it made the words jump a pixel or two.
 */
function topOffset(font: string, size: number): number {
  const c = measurer();
  if (!c) return 2;
  c.font = font;
  const m = c.measureText("Hg");
  const a = m.fontBoundingBoxAscent;
  const d = m.fontBoundingBoxDescent;
  const em = m.emHeightAscent;
  if (!Number.isFinite(a) || !Number.isFinite(d)) return 2;
  return (textLineHeight(size) - (a + d)) / 2 + a - (Number.isFinite(em) ? em : size * 0.8);
}

export interface Block {
  lines: string[];
  w: number;
  h: number;
  lineH: number;
  top: number;
  font: string;
}
const blocks = new Map<string, Block>();

/** The words broken into lines (their own, and where they pass `wrap` px), and the size they take. */
export function measureBlock(text: string, s: Pick<DrawStyle, "size" | "weight" | "italic">, wrap?: number): Block {
  const size = s.size ?? 14;
  const font = fontOf(s);
  const key = `${font}|${wrap ? Math.round(wrap) : ""}|${text}`;
  const had = blocks.get(key);
  if (had) return had;
  const lines: string[] = [];
  let w = 0;
  const put = (l: string) => {
    lines.push(l);
    w = Math.max(w, widthOf(l, font, size));
  };
  for (const para of text.split("\n")) {
    if (!wrap || widthOf(para, font, size) <= wrap) {
      put(para);
      continue;
    }
    let line = "";
    for (const word of para.split(/(?<= )/)) {
      if (widthOf((line + word).trimEnd(), font, size) <= wrap) {
        line += word;
        continue;
      }
      if (line) put(line.trimEnd());
      line = "";
      // A word longer than the whole line breaks where it must.
      for (const ch of word) {
        if (line && widthOf((line + ch).trimEnd(), font, size) > wrap) {
          put(line);
          line = "";
        }
        line += ch;
      }
    }
    put(line.trimEnd());
  }
  const lineH = textLineHeight(size);
  const out: Block = { lines, w: wrap ? Math.round(wrap) : w, h: lines.length * lineH, lineH, top: topOffset(font, size), font };
  // The page's own font can arrive after the first words are drawn: measured again until it has.
  if (typeof document !== "undefined" && document.fonts?.status !== "loaded") return out;
  if (blocks.size > 400) blocks.clear();
  blocks.set(key, out);
  return out;
}

const solid = (c: string) => c.slice(0, 7);
/** Dark or white words, whichever reads better on this colour. */
export function inkOn(fill: string): string {
  const n = parseInt(fill.slice(1, 7), 16);
  const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const l = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return 1.05 / (l + 0.05) >= 3 ? "#ffffff" : "#131722";
}
export const hasChip = (s: DrawStyle) => Boolean(s.fillOn || s.borderOn);

/** What the "lbWords" figure draws: a block whose (ax, ay) share sits at x, y (nudged dx, dy), turned by `angle`. */
interface WordsAttrs {
  x: number;
  y: number;
  ax: number;
  ay: number;
  dx: number;
  dy: number;
  angle: number;
  block: Block;
  align: Align;
  color: string;
  fill?: string;
  border?: string;
  /** Selected or pointed at: the thin blue box. */
  box?: string;
}

const boxOf = (a: WordsAttrs) => {
  const chip = a.fill || a.border;
  const [px, py] = chip ? [PAD_X, PAD_Y] : [4, 2];
  const left = -a.ax * a.block.w + a.dx;
  const top = -a.ay * a.block.h + a.dy;
  return { left, top, x: left - px, y: top - py, w: a.block.w + 2 * px, h: a.block.h + 2 * py };
};

let registered = false;
export function registerWords() {
  if (registered) return;
  registered = true;
  registerFigure({
    name: "lbWords",
    checkEventOn: (c: Pt, attrs: WordsAttrs | WordsAttrs[]) =>
      ([] as WordsAttrs[]).concat(attrs).some((a) => {
        const cos = Math.cos(-a.angle), sin = Math.sin(-a.angle);
        const ux = (c.x - a.x) * cos - (c.y - a.y) * sin;
        const uy = (c.x - a.x) * sin + (c.y - a.y) * cos;
        const b = boxOf(a);
        return ux >= b.x && ux <= b.x + b.w && uy >= b.y && uy <= b.y + b.h;
      }),
    draw: (ctx: CanvasRenderingContext2D, attrs: WordsAttrs | WordsAttrs[]) => {
      for (const a of ([] as WordsAttrs[]).concat(attrs)) {
        const b = boxOf(a);
        ctx.save();
        ctx.translate(a.x, a.y);
        if (a.angle) ctx.rotate(a.angle);
        const shape = (grow = 0) => {
          ctx.beginPath();
          ctx.roundRect(b.x - grow, b.y - grow, b.w + 2 * grow, b.h + 2 * grow, a.fill || a.border ? RADIUS : 2);
        };
        ctx.setLineDash([]);
        ctx.lineWidth = 1;
        if (a.fill) {
          shape();
          ctx.fillStyle = a.fill;
          ctx.fill();
        }
        if (a.border) {
          shape(-0.5);
          ctx.strokeStyle = a.border;
          ctx.stroke();
        }
        if (a.box) {
          shape(a.fill || a.border ? 2 : 0);
          ctx.strokeStyle = a.box;
          ctx.stroke();
        }
        ctx.font = a.block.font;
        ctx.fillStyle = a.color;
        ctx.textBaseline = "top";
        ctx.textAlign = a.align;
        const x = b.left + (a.align === "center" ? a.block.w / 2 : a.align === "right" ? a.block.w : 0);
        a.block.lines.forEach((l, k) => ctx.fillText(l, x, b.top + k * a.block.lineH + a.block.top));
        ctx.restore();
      }
    },
  } as never);
}

/** The Text tool's chip at its point (the words start 2 px in, as the editor's do). */
export function textFigure(at: Pt, text: string, s: DrawStyle, box?: string) {
  const attrs: WordsAttrs = {
    x: at.x, y: at.y, ax: 0, ay: 0, dx: 2, dy: 0, angle: 0,
    block: measureBlock(text, s, s.wrap),
    align: s.align ?? "left",
    color: s.color,
    fill: s.fillOn ? s.fill : undefined,
    border: s.borderOn ? (s.border ?? s.color) : undefined,
    box,
  };
  return { type: "lbWords", attrs, styles: {} };
}
/** The Text tool's box on the chart, from its point. */
export function textBox(at: Pt, text: string, s: DrawStyle) {
  const b = boxOf(textFigure(at, text, s).attrs);
  return { x0: at.x + b.x, y0: at.y + b.y, x1: at.x + b.x + b.w, y1: at.y + b.y + b.h };
}

const AX: Record<Align, number> = { left: 0, center: 0.5, right: 1 };
const AY: Record<VAlign, number> = { top: 0, middle: 0.5, bottom: 1 };

export interface Anchor extends Pt {
  ax: number;
  ay: number;
  dx: number;
  dy: number;
  angle: number;
  wrap?: number;
  /** On the line itself: a chip in the line's colour, so the line doesn't run through the words. */
  onLine?: boolean;
}

/** Where a drawing's words go. `c` are its points on screen (a rectangle's already moved off their bars). */
export function wordsAnchor(name: string, c: Pt[], size: { width: number; height: number }, s: DrawStyle): Anchor | null {
  if (!c[0]) return null;
  const h: Align = s.align ?? "center";
  const v: VAlign = s.valign ?? (LINES.has(name) ? "top" : "middle");
  const ax = AX[h];
  if (name === "rect" || name === "circle") {
    if (!c[1]) return null;
    let x0: number, x1: number, y0: number, y1: number;
    if (name === "rect") {
      [x0, x1, y0, y1] = [Math.min(c[0].x, c[1].x), Math.max(c[0].x, c[1].x), Math.min(c[0].y, c[1].y), Math.max(c[0].y, c[1].y)];
    } else {
      // The square that fits inside the ring.
      const r = Math.hypot(c[1].x - c[0].x, c[1].y - c[0].y) * 0.72;
      [x0, x1, y0, y1] = [c[0].x - r, c[0].x + r, c[0].y - r, c[0].y + r];
    }
    const pad = name === "rect" ? 8 : 2;
    return { x: x0 + pad + (x1 - x0 - 2 * pad) * ax, y: y0 + pad + (y1 - y0 - 2 * pad) * AY[v], ax, ay: AY[v], dx: 0, dy: 0, angle: 0, wrap: Math.max(MIN_WRAP, x1 - x0 - 2 * pad) };
  }
  const gap = 4 + s.width / 2;
  // Above the line the words' bottom is at it; below, their top.
  const ay = v === "top" ? 1 : v === "bottom" ? 0 : 0.5;
  const dy = v === "top" ? -gap : v === "bottom" ? gap : 0;
  if (name === "horizontalStraightLine" || name === "horizontalRayLine") {
    const from = name === "horizontalRayLine" ? c[0].x : 0;
    const to = Math.max(from + 40, size.width);
    return { x: from + (to - from) * ax, y: c[0].y, ax, ay, dx: h === "left" ? 14 : h === "right" ? -14 : 0, dy, angle: 0, onLine: v === "middle" };
  }
  if (!c[1]) return null;
  const [a, b] = c[0].x <= c[1].x ? [c[0], c[1]] : [c[1], c[0]];
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const at = { x: a.x + (b.x - a.x) * ax, y: a.y + (b.y - a.y) * ax };
  const dx = h === "left" ? 8 : h === "right" ? -8 : 0;
  if (name === "parallelStraightLine") {
    // The words sit between the two lines (just above the middle one, when it's shown), or outside them.
    const off = channelGap(c);
    if (v === "middle" && s.mid !== false) return { x: at.x, y: at.y + off / 2, ax, ay: 1, dx, dy: -4, angle };
    const shift = v === "top" ? Math.min(0, off) : v === "bottom" ? Math.max(0, off) : off / 2;
    return { x: at.x, y: at.y + shift, ax, ay, dx, dy, angle };
  }
  return { ...at, ax, ay, dx, dy, angle, onLine: v === "middle" };
}

/** The words' own look on a drawing: their colour, and the chip when they sit on the line. */
export function wordsLook(s: DrawStyle, at: Pick<Anchor, "onLine">) {
  const line = solid(s.color);
  return at.onLine ? { fill: line, color: s.textColor && solid(s.textColor) !== line ? s.textColor : inkOn(line) } : { color: s.textColor ?? line };
}

/** The words on a line, a channel or inside a shape. */
export function wordsFigure(name: string, c: Pt[], size: { width: number; height: number }, text: string, s: DrawStyle) {
  const at = wordsAnchor(name, c, size, s);
  if (!at) return null;
  const { wrap, onLine, ...place } = at;
  const attrs: WordsAttrs = { ...place, block: measureBlock(text, s, wrap && measureBlock(text, s).w > wrap ? wrap : undefined), align: s.align ?? "center", ...wordsLook(s, { onLine }) };
  return { type: "lbWords", attrs, styles: {} };
}
