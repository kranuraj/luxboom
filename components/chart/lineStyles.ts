// Members' own colours and line thickness for the three indicators (saved in the browser).
// Anything not changed follows the theme's palette.
import type { Palette } from "./palette";

export type Panel = "boom" | "pac" | "cp" | "avwap" | "rs" | "dvrs" | "rsi" | "vol" | "sqz" | "chan" | "aura" | "stage" | "tp" | "tight";

/**
 * One editable part of an indicator: a palette colour, a thickness when it is a line, the group it
 * is listed under, and (`toggle`) the LuxBoom option that shows or hides it.
 */
export type StyleField = { id: string; label: string; color: string; width?: number; group: string; toggle?: string; /** `width` is a dot size, not a line. */ dot?: boolean };

/** `color` is the palette key ("ema0" → pal.ema[0], "vol.Hu" → pal.vol.Hu); `width` the default thickness. */
export const STYLE_FIELDS: Record<Panel, StyleField[]> = {
  boom: [
    { id: "ema0", label: "EMA 10", color: "ema0", width: 1, group: "Moving averages", toggle: "emas.0" },
    { id: "ema1", label: "EMA 20", color: "ema1", width: 1, group: "Moving averages", toggle: "emas.1" },
    { id: "ema2", label: "EMA 50", color: "ema2", width: 1, group: "Moving averages", toggle: "emas.2" },
    { id: "ema3", label: "EMA 200", color: "ema3", width: 1, group: "Moving averages", toggle: "emas.3" },
    { id: "greenDark", label: "Green Dot (dark)", color: "greenDark", group: "Signals", toggle: "signals" },
    { id: "greenLight", label: "Green Dot (light)", color: "greenLight", group: "Signals" },
    { id: "redDark", label: "Red Dot (dark)", color: "redDark", group: "Signals" },
    { id: "redLight", label: "Red Dot (light)", color: "redLight", group: "Signals" },
    { id: "greenLine", label: "Green signal line", color: "greenLine", width: 1, group: "Signals", toggle: "greenLine" },
    { id: "redLine", label: "Red signal line", color: "redLine", width: 1, group: "Signals", toggle: "redLine" },
    { id: "momentum", label: "Momentum mark ▲", color: "momentum", group: "Signals", toggle: "momentum" },
    { id: "purple", label: "GD Breakout", color: "purple", group: "Signals", toggle: "breakout" },
    { id: "golden", label: "Golden Cross", color: "golden", group: "Signals", toggle: "golden" },
    { id: "vHu", label: "High volume up", color: "vol.Hu", group: "Volume candles", toggle: "volumeCandles" },
    { id: "vHd", label: "High volume down", color: "vol.Hd", group: "Volume candles" },
    { id: "vNu", label: "Normal volume up", color: "vol.Nu", group: "Volume candles" },
    { id: "vNd", label: "Normal volume down", color: "vol.Nd", group: "Volume candles" },
    { id: "vLu", label: "Low volume up", color: "vol.Lu", group: "Volume candles" },
    { id: "vLd", label: "Low volume down", color: "vol.Ld", group: "Volume candles" },
    { id: "ayqUp", label: "A / Y / Q on an up day", color: "ayqUp", group: "Volume records", toggle: "ayq" },
    { id: "ayqDown", label: "A / Y / Q on a down day", color: "ayqDown", group: "Volume records" },
  ],
  avwap: [
    { id: "avwapBreakout", label: "From the latest GD Breakout", color: "avwapBreakout", width: 1.5, group: "Anchors", toggle: "avwapBreakout" },
    { id: "avwapDot", label: "From the latest Green Dot", color: "avwapDot", width: 1.5, group: "Anchors", toggle: "avwapDot" },
    { id: "avwapHigh", label: "From the latest swing high", color: "avwapHigh", width: 1.5, group: "Anchors", toggle: "avwapHigh" },
    { id: "avwapLow", label: "From the latest swing low", color: "avwapLow", width: 1.5, group: "Anchors", toggle: "avwapLow" },
  ],
  pac: [
    { id: "pacBull", label: "Bullish structure (BOS / CHoCH)", color: "pacBull", group: "Structure (BOS / CHoCH)" },
    { id: "pacBear", label: "Bearish structure (BOS / CHoCH)", color: "pacBear", group: "Structure (BOS / CHoCH)" },
    { id: "pacObBull", label: "Order blocks: bullish", color: "pacObBull", group: "Order blocks", toggle: "pacOb" },
    { id: "pacObBear", label: "Order blocks: bearish", color: "pacObBear", group: "Order blocks" },
    { id: "pacIobBull", label: "Swing order blocks: bullish", color: "pacIobBull", group: "Order blocks", toggle: "pacIob" },
    { id: "pacIobBear", label: "Swing order blocks: bearish", color: "pacIobBear", group: "Order blocks" },
    { id: "pacEqual", label: "Equal highs / lows (EQH / EQL)", color: "pacEqual", group: "Liquidity", toggle: "pacEqual" },
    { id: "pacPremium", label: "Premium zone", color: "pacPremium", group: "Premium / discount", toggle: "pacZones" },
    { id: "pacEquilibrium", label: "Equilibrium", color: "pacEquilibrium", group: "Premium / discount" },
    { id: "pacDiscount", label: "Discount zone", color: "pacDiscount", group: "Premium / discount" },
    { id: "pacFvgBull", label: "Fair value gaps: bullish", color: "pacFvgBull", group: "Fair value gaps", toggle: "pacFvg" },
    { id: "pacFvgBear", label: "Fair value gaps: bearish", color: "pacFvgBear", group: "Fair value gaps" },
  ],
  cp: [
    { id: "cpEngulf", label: "Engulfing (E)", color: "cpEngulf", group: "Patterns", toggle: "cpEngulf" },
    { id: "cpHammer", label: "Hammer (H)", color: "cpHammer", group: "Patterns", toggle: "cpHammer" },
    { id: "cpInside", label: "Inside bar (IB box)", color: "cpInside", group: "Patterns", toggle: "cpInside" },
    { id: "cpDouble", label: "Double bottom (DB)", color: "cpDouble", group: "Patterns", toggle: "cpDouble" },
    { id: "cpDoubleTop", label: "Double top (DT)", color: "cpDoubleTop", group: "Patterns", toggle: "cpDoubleTop" },
    { id: "cpVcp", label: "VCP (volatility contraction)", color: "cpVcp", group: "Patterns", toggle: "cpVcp" },
    { id: "cpEngulfBear", label: "Bearish engulfing", color: "cpEngulfBear", group: "Bearish colours" },
    { id: "cpHammerBear", label: "Shooting star (bearish hammer)", color: "cpHammerBear", group: "Bearish colours" },
    { id: "cpInsideFill", label: "Inside bar fill", color: "cpInsideFill", group: "Bearish colours" },
  ],
  rs: [
    { id: "rs", label: "RS line", color: "rsWeakBull", width: 2, group: "RS line" },
    { id: "rsStrongBull", label: "Strong up", color: "rsStrongBull", group: "RS line" },
    { id: "rsWeakBear", label: "Weak down", color: "rsWeakBear", group: "RS line" },
    { id: "rsStrongBear", label: "Strong down", color: "rsStrongBear", group: "RS line" },
    { id: "rsNeutral", label: "Neutral", color: "rsNeutral", group: "RS line" },
    { id: "rsFast", label: "EMA 10", color: "rsFast", width: 1, group: "Averages" },
    { id: "rsSlow", label: "SMA 50", color: "rsSlow", width: 1, group: "Averages" },
    { id: "cloudUp", label: "Cloud (EMA above SMA)", color: "cloudUp", group: "Averages" },
    { id: "cloudDown", label: "Cloud (EMA below SMA)", color: "cloudDown", group: "Averages" },
    { id: "bgBull", label: "Uptrend", color: "bgBull", group: "Background" },
    { id: "bgBear", label: "Downtrend", color: "bgBear", group: "Background" },
    { id: "bgNeutral", label: "Sideways", color: "bgNeutral", group: "Background" },
    { id: "rsNewHigh", label: "RS new high", color: "rsNewHigh", width: 2, dot: true, group: "Marks" },
    { id: "rsBefore", label: "RS new high before price", color: "rsBefore", width: 2, dot: true, group: "Marks" },
    { id: "crossBull", label: "Bullish cross", color: "crossBull", group: "Marks" },
    { id: "crossBear", label: "Bearish cross", color: "crossBear", group: "Marks" },
  ],
  dvrs: [
    { id: "dvrsLine", label: "RS line above its average", color: "dvrsLine", width: 2, group: "RS line" },
    { id: "dvrsWeak", label: "RS line below its average", color: "dvrsWeak", group: "RS line" },
    { id: "dvrsAvg", label: "Average", color: "dvrsAvg", width: 1, group: "RS line", toggle: "dvrsAvgOn" },
    { id: "dvrsAbove", label: "Fill above the average", color: "dvrsAbove", group: "RS line" },
    { id: "dvrsBelow", label: "Fill below the average", color: "dvrsBelow", group: "RS line" },
    { id: "dvrsBgBull", label: "Above a rising average", color: "dvrsBgBull", group: "Background", toggle: "dvrsBg" },
    { id: "dvrsBgBear", label: "Below a falling average", color: "dvrsBgBear", group: "Background" },
    { id: "dvrsBgNeutral", label: "Neither", color: "dvrsBgNeutral", group: "Background" },
    { id: "dvrsNewHigh", label: "RS new high", color: "dvrsNewHigh", width: 2, dot: true, group: "Marks", toggle: "dvrsNewHigh" },
    { id: "dvrsBefore", label: "RS new high before price", color: "dvrsBefore", width: 2, dot: true, group: "Marks", toggle: "dvrsBefore" },
    { id: "dvrsUp", label: "Cross marks (▲ above)", color: "dvrsUp", group: "Marks", toggle: "dvrsCross" },
    { id: "dvrsDown", label: "Cross marks (▼ below)", color: "dvrsDown", group: "Marks" },
  ],
  rsi: [
    { id: "rsiLine", label: "RSI 14", color: "rsiLine", width: 2, group: "Lines" },
    { id: "rsiMa", label: "Average (14)", color: "rsiMa", width: 1, group: "Lines" },
    { id: "rsiLevel", label: "70 / 50 / 30 levels", color: "rsiLevel", group: "Zones" },
    { id: "rsiBand", label: "30–70 band", color: "rsiBand", group: "Zones" },
    { id: "rsiOver", label: "Overbought fill", color: "rsiOver", group: "Zones" },
    { id: "rsiUnder", label: "Oversold fill", color: "rsiUnder", group: "Zones" },
  ],
  vol: [
    { id: "volUp", label: "Up volume", color: "volUp", group: "Volume bars" },
    { id: "volDown", label: "Down volume", color: "volDown", group: "Volume bars" },
    { id: "volLow", label: "Low volume", color: "volLow", group: "Volume bars" },
    { id: "volPocket", label: "Pocket pivot", color: "volPocket", group: "Volume bars" },
    { id: "volDry", label: "Dry volume", color: "volDry", group: "Volume bars" },
    { id: "volLowest", label: "Lowest volume", color: "volLowest", group: "Volume bars" },
    { id: "volSma", label: "SMA 50", color: "volSma", width: 2, group: "Average" },
  ],
  // Its own indicator now (was part of LuxBoom); the same ids, so members' colours carry over.
  chan: [
    { id: "channelLine", label: "Channel lines", color: "channelLine", group: "Deviation channel" },
    { id: "channelOuter", label: "Outer fill", color: "channelOuter", group: "Deviation channel" },
    { id: "channelInner", label: "Inner fill", color: "channelInner", group: "Deviation channel" },
  ],
  aura: [
    { id: "auraFill", label: "Channel fill (colour and opacity)", color: "auraFill", group: "LuxSuper" },
    { id: "auraFill2", label: "Gradient colour (bottom, when Gradient is on)", color: "auraFill2", group: "LuxSuper" },
    { id: "auraEdge", label: "Channel edges", color: "auraEdge", width: 1, group: "LuxSuper" },
  ],
  stage: [
    { id: "stage1", label: "Stage 1 (basing)", color: "stage1", group: "Stages" },
    { id: "stage2", label: "Stage 2 (advancing)", color: "stage2", group: "Stages" },
    { id: "stage3", label: "Stage 3 (topping)", color: "stage3", group: "Stages" },
    { id: "stage4", label: "Stage 4 (declining)", color: "stage4", group: "Stages" },
    { id: "stageMa", label: "30-week average (flat)", color: "stageMaFlat", width: 2, group: "Lines" },
    { id: "stageBox", label: "Stage 1 / Stage 3 box", color: "stageBox", width: 2, group: "Lines" },
  ],
  tp: [{ id: "tpLine", label: "Colour and thickness", color: "tpLine", width: 2, group: "Look" }],
  tight: [
    { id: "tightLine", label: "Tightness", color: "tightLine", width: 2, group: "Look" },
    { id: "tightZone", label: "Tight zone", color: "tightZone", group: "Look" },
  ],
  sqz: [
    { id: "sqzUp", label: "Above 0, rising", color: "sqzUp", group: "Momentum histogram" },
    { id: "sqzUpFall", label: "Above 0, falling", color: "sqzUpFall", group: "Momentum histogram" },
    { id: "sqzDown", label: "Below 0, falling", color: "sqzDown", group: "Momentum histogram" },
    { id: "sqzDownRise", label: "Below 0, rising", color: "sqzDownRise", group: "Momentum histogram" },
    { id: "sqzHigh", label: "High compression", color: "sqzHigh", group: "Squeeze dots" },
    { id: "sqzMid", label: "Mid compression", color: "sqzMid", group: "Squeeze dots" },
    { id: "sqzLow", label: "Low compression", color: "sqzLow", group: "Squeeze dots" },
    { id: "sqzNone", label: "No squeeze", color: "sqzNone", group: "Squeeze dots" },
  ],
};

export type LineStyles = { colors: Record<string, string>; widths: Record<string, number> };
export const EMPTY_STYLES: LineStyles = { colors: {}, widths: {} };

/** #rrggbb, or #rrggbbaa with opacity. */
const HEX = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;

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
  const out = { ...pal, ema: [...pal.ema], vol: { ...pal.vol } } as Palette & Record<string, unknown>;
  const fields = Object.values(STYLE_FIELDS).flat();
  for (const [id, color] of Object.entries(s.colors)) {
    const field = fields.find((f) => f.id === id);
    if (!field) continue;
    const m = /^ema(\d)$/.exec(field.color);
    if (m) out.ema[Number(m[1])] = color;
    else if (field.color.startsWith("vol.")) out.vol[field.color.slice(4)] = color;
    else out[field.color] = color;
  }
  // A dot's lighter shade follows its darker one unless it was chosen too.
  if (s.colors.greenDark && !s.colors.greenLight) out.greenLight = s.colors.greenDark.slice(0, 7) + "99";
  if (s.colors.redDark && !s.colors.redLight) out.redLight = s.colors.redDark.slice(0, 7) + "99";
  return out as Palette;
}

/** A field's current colour as #rrggbb (for the colour picker). */
export function fieldColor(pal: Palette, f: StyleField): string {
  const m = /^ema(\d)$/.exec(f.color);
  const v = m ? pal.ema[Number(m[1])] : f.color.startsWith("vol.") ? pal.vol[f.color.slice(4)] : (pal as unknown as Record<string, string>)[f.color];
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
  const m = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)/i.exec(v);
  if (!m) return "#000000";
  const hex = "#" + [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, "0")).join("");
  // Keep a see-through default's opacity (#rrggbbaa).
  const a = m[4] === undefined ? 1 : Number(m[4]);
  return a >= 1 ? hex : hex + Math.round(a * 255).toString(16).padStart(2, "0");
}
