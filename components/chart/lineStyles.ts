// Members' own colours and line thickness for the three indicators (saved in the browser).
// Anything not changed follows the theme's palette.
import type { Palette } from "./palette";

export type Panel = "boom" | "rs" | "vol";

/** One editable line or mark: a palette colour, and a thickness when it is a line. */
export type StyleField = { id: string; label: string; color: string; width?: number };

/** `color` is the palette key ("ema0" → pal.ema[0]); `width` is the default thickness. */
export const STYLE_FIELDS: Record<Panel, StyleField[]> = {
  boom: [
    { id: "ema0", label: "EMA 10", color: "ema0", width: 1 },
    { id: "ema1", label: "EMA 20", color: "ema1", width: 1 },
    { id: "ema2", label: "EMA 50", color: "ema2", width: 1 },
    { id: "ema3", label: "EMA 200", color: "ema3", width: 1 },
    { id: "greenLine", label: "Green signal line", color: "greenLine", width: 1 },
    { id: "redLine", label: "Red signal line", color: "redLine", width: 1 },
    { id: "greenDark", label: "Green Dot", color: "greenDark" },
    { id: "redDark", label: "Red Dot", color: "redDark" },
    { id: "purple", label: "GD Breakout", color: "purple" },
  ],
  rs: [
    { id: "rs", label: "RS line", color: "rsWeakBull", width: 2 },
    { id: "rsStrongBull", label: "RS line: strong up", color: "rsStrongBull" },
    { id: "rsStrongBear", label: "RS line: strong down", color: "rsStrongBear" },
    { id: "rsNeutral", label: "RS line: neutral", color: "rsNeutral" },
    { id: "rsFast", label: "EMA 10", color: "rsFast", width: 1 },
    { id: "rsSlow", label: "SMA 50", color: "rsSlow", width: 1 },
  ],
  vol: [
    { id: "volUp", label: "Up volume", color: "volUp" },
    { id: "volDown", label: "Down volume", color: "volDown" },
    { id: "volLow", label: "Low volume", color: "volLow" },
    { id: "volPocket", label: "Pocket pivot", color: "volPocket" },
    { id: "volSma", label: "SMA 50", color: "volSma", width: 2 },
  ],
};

export type LineStyles = { colors: Record<string, string>; widths: Record<string, number> };
export const EMPTY_STYLES: LineStyles = { colors: {}, widths: {} };

const HEX = /^#[0-9a-f]{6}$/i;

/** Only well-formed values survive (they come from localStorage). */
export function cleanStyles(raw: unknown): LineStyles {
  const ids = new Set(Object.values(STYLE_FIELDS).flat().map((f) => f.id));
  const r = (raw ?? {}) as Partial<LineStyles>;
  const colors: Record<string, string> = {};
  const widths: Record<string, number> = {};
  for (const [k, v] of Object.entries(r.colors ?? {})) if (ids.has(k) && typeof v === "string" && HEX.test(v)) colors[k] = v;
  for (const [k, v] of Object.entries(r.widths ?? {})) if (ids.has(k) && typeof v === "number" && v >= 1 && v <= 4) widths[k] = v;
  return { colors, widths };
}

/** The palette with the member's colours applied. */
export function styledPalette(pal: Palette, s: LineStyles): Palette {
  const out = { ...pal, ema: [...pal.ema] } as Palette & Record<string, unknown>;
  for (const [id, color] of Object.entries(s.colors)) {
    const field = Object.values(STYLE_FIELDS).flat().find((f) => f.id === id);
    if (!field) continue;
    const m = /^ema(\d)$/.exec(field.color);
    if (m) out.ema[Number(m[1])] = color;
    else out[field.color] = color;
    // The light shade of a dot follows its dark one.
    if (id === "greenDark") out.greenLight = color + "99";
    if (id === "redDark") out.redLight = color + "99";
    // The RS line's middle shades follow the main RS colour.
    if (id === "rs") out.rsWeakBull = color;
  }
  return out as Palette;
}

/** A field's current colour as #rrggbb (for the colour picker). */
export function fieldColor(pal: Palette, f: StyleField): string {
  const m = /^ema(\d)$/.exec(f.color);
  const v = m ? pal.ema[Number(m[1])] : (pal as unknown as Record<string, string>)[f.color];
  return toHex(v);
}

export function fieldWidth(s: LineStyles, f: StyleField, compact = false): number {
  const w = s.widths[f.id] ?? f.width ?? 1;
  // Phones draw the two thick lines a touch thinner unless the member chose a thickness.
  return s.widths[f.id] === undefined && compact && w === 2 ? 1.5 : w;
}

function toHex(v: string | undefined): string {
  if (!v) return "#000000";
  if (HEX.test(v)) return v.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(v)) return "#" + [...v.slice(1)].map((c) => c + c).join("").toLowerCase();
  const m = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(v);
  if (!m) return "#000000";
  return "#" + [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, "0")).join("");
}
