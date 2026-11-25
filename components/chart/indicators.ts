// LuxBoom, LuxRS and LuxVol as KLineCharts indicators. They only draw: every value arrives finished
// from the server in the page's payload (indicator.extendData).
import { registerIndicator, IndicatorSeries, type IndicatorDrawParams, type KLineData } from "klinecharts";
import type { ChartPayload, Num } from "@/lib/chart/payload";
import { adrBand } from "@/lib/adr";
import { fieldWidth, STYLE_FIELDS, type LineStyles } from "./lineStyles";
import type { Palette } from "./palette";

export interface BoomOptions {
  emas: [boolean, boolean, boolean, boolean];
  volumeCandles: boolean;
  signals: boolean;
  breakout: boolean;
  golden: boolean;
  ayq: boolean;
  channel: boolean;
  /** The deviation channel runs on to the chart's right edge (TradingView's "Extend right"). */
  channelExtend: boolean;
  table: boolean;
  /** Which rows the info table shows. */
  tableRows: TableRows;
  /** The ticker and timeframe, large and faint behind the candles (TradingView's symbol watermark). */
  watermark: boolean;
  /** Its colour with opacity (#rrggbbaa); empty = the theme's text colour, very faint. */
  watermarkColor: string;
  /** Where it sits: a corner or the centre. */
  watermarkPos: WatermarkPos;
  /** Its size, 1 (small) to 4 (the full, original size). */
  watermarkSize: number;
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
  emas: [true, true, true, true],
  volumeCandles: true,
  signals: true,
  breakout: true,
  golden: true,
  ayq: true,
  channel: true,
  channelExtend: false,
  table: true,
  tableRows: { adr: true, rsi: true, from52: true, high52: false, ema10: false },
  watermark: true,
  watermarkColor: "",
  watermarkPos: "c",
  watermarkSize: 4,
};

export interface Extend {
  p: ChartPayload;
  pal: Palette;
  boom: BoomOptions;
  compact: boolean;
  /** The member's line thickness choices (colours are already in `pal`). */
  styles: LineStyles;
  /** Chart type: plain candles, volume candles (width by volume, as on TradingView) or Heikin Ashi. */
  kind?: "candles" | "volume" | "ha" | "line";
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
) {
  let rows = rowsIn;
  if (!rows.length) return;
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
    ctx.fillStyle = pal.tableBg;
    ctx.fillRect(L, T, R - L, B - T);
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
}

/** Draws a polyline through the visible bars of a series, breaking at gaps. */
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

// ── LuxBoom (main pane) ──────────────────────────────────────────────────────

function drawBoom({ ctx, kLineDataList, indicator, visibleRange, bounding, barSpace, xAxis, yAxis }: IndicatorDrawParams): boolean {
  const ext = indicator.extendData as Extend | undefined;
  if (!ext) return true;
  const { p, pal, boom: o, compact } = ext;
  const { from, to } = visibleRange;
  const x = (i: number) => xAxis.convertToPixel(i);
  const y = (v: number) => yAxis.convertToPixel(v);
  const c = p.candles;
  const b = p.boom;
  const half = barSpace.halfGapBar;
  const inView = (i: number) => i >= from - 1 && i <= to;

  // Watermark: the ticker and timeframe, large and very faint in the middle, behind everything.
  if (o.watermark) {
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

  // Deviation channel: fills between the levels, then dashed lines.
  if (o.channel && b.channel) {
    const ch = b.channel;
    const x1 = x(ch.from);
    const xEnd = x(ch.to);
    // Extend right: each level carries on in a straight line to the chart's right edge.
    const x2 = o.channelExtend ? Math.max(xEnd, bounding.width) : xEnd;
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

  // The candles, in LuxBoom's volume colours (and the purple breakout candle) for every chart type, drawn
  // over the hidden stock candles. Prices come from the chart's own data, so Heikin Ashi draws its
  // averaged candles. Volume candles: each body is as wide as its volume compared with the biggest
  // volume on screen (TradingView's volume candles), from a fifth of the bar up to its full width.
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
    let maxVol = 0;
    if (ext.kind === "volume") for (let i = first; i < end; i++) maxVol = Math.max(maxVol, c.volume[i] || 0);
    const full = Math.max(1, barSpace.bar);
    const plain = Math.max(1, barSpace.gapBar);
    for (let i = first; i < end; i++) {
      const up = close(i) >= open(i);
      const key = b.volKey[i];
      const color = breakoutBars.has(i) ? pal.purple : key ? pal.vol[key] : up ? pal.vol.Nu : pal.vol.Nd;
      // Never thinner than a fifth of the bar, so a single huge day doesn't turn the rest into hairlines.
      const body = ext.kind === "volume" && maxVol > 0 ? Math.max(1, full * (0.2 + (0.8 * (c.volume[i] || 0)) / maxVol)) : plain;
      const cx = Math.round(x(i));
      ctx.fillStyle = color;
      ctx.fillRect(cx - 0.5, y(high(i)), 1, Math.max(1, y(low(i)) - y(high(i))));
      const top = y(Math.max(open(i), close(i)));
      const bottom = y(Math.min(open(i), close(i)));
      ctx.fillRect(Math.round(cx - body / 2), top, Math.max(1, Math.round(body)), Math.max(1, bottom - top));
    }
  }

  // EMAs.
  b.ema.forEach((s, k) => {
    if (o.emas[k]) strokeSeries(ctx, s, from, to, x, y, pal.ema[k], lw(ext, `ema${k}`));
  });

  // Signal lines: the latest Green Dot's high and Red Dot's low, extended right.
  if (o.signals) {
    for (const [lineAt, color, id] of [[b.greenLine, pal.greenLine, "greenLine"], [b.redLine, pal.redLine, "redLine"]] as const) {
      if (!lineAt) continue;
      ctx.lineWidth = lw(ext, id);
      const yy = Math.round(y(lineAt.price)) + 0.5;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(x(lineAt.index), yy);
      ctx.lineTo(bounding.width, yy);
      ctx.stroke();
    }
    // A fixed gap from the candle, like TradingView's "below bar" / "above bar" marks.
    const r = compact ? 3.4 : 4.2;
    const gap = compact ? 4 : 5;
    for (const [i, dark] of b.greenDots) if (inView(i)) dot(ctx, x(i), y(c.low[i]) + gap + r, r, dark ? pal.greenDark : pal.greenLight);
    for (const [i, dark] of b.redDots) if (inView(i)) dot(ctx, x(i), y(c.high[i]) - gap - r, r, dark ? pal.redDark : pal.redLight);
  }

  // Breakout marker: ◆ under the latest breakout candle (the indicator shows the last one).
  if (o.breakout && b.breakouts.length) {
    const [i] = b.breakouts[b.breakouts.length - 1];
    if (inView(i)) {
      // ◆ the same gap below the candle as the Green Dots (below the dot if both are on this candle).
      const d = compact ? 5 : 6.5;
      const gap = compact ? 4 : 5;
      const dotR = compact ? 3.4 : 4.2;
      const below = o.signals && b.greenDots.some(([g]) => g === i) ? 2 * dotR + gap : 0;
      const cx = x(i);
      const cy = y(c.low[i]) + gap + below + d;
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
    const dotR = compact ? 3.4 : 4.2;
    const redAt = new Set(o.signals ? b.redDots.map(([i]) => i) : []);
    for (const [i, letter, up] of b.ayq.slice(-100)) {
      if (!inView(i)) continue;
      ctx.fillStyle = up ? pal.ayqUp : pal.ayqDown;
      ctx.fillText(letter, x(i), y(c.high[i]) - gap - (redAt.has(i) ? 2 * dotR + gap : 0));
    }
  }

  // Info table and watermark.
  if (o.table) {
    const info = p.info;
    const cells: Cell[] = [];
    if (o.tableRows.adr && info.adr !== null) cells.push({ label: "ADR", value: pct(info.adr), color: adrColor(info.adr, pal) });
    if (o.tableRows.rsi && info.rsi !== null) cells.push({ label: "RSI", value: info.rsi.toFixed(2), color: rsiColor(info.rsi, pal) });
    if (o.tableRows.from52 && info.fromHigh52 !== null) cells.push({ label: "52W High", value: pct(info.fromHigh52), color: pal.neutral });
    if (o.tableRows.high52 && info.high52 !== null)
      cells.push({ label: "52W High", value: `₹${info.high52.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`, color: pal.neutral });
    if (o.tableRows.ema10 && info.ema10Dist !== null)
      cells.push({ label: "From EMA 10 –", value: pct(info.ema10Dist), color: info.ema10Dist >= 0 ? pal.bull : pal.bear });
    const rows = oneRow(cells);
    if (rows.length) drawTable(ctx, rows, compact ? "top-left" : "top-right", bounding.width, bounding.height, pal, tableSize(compact), 0, compact);
  }
  ctx.font = `${compact ? 10 : 12}px ${FONT}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.fillStyle = pal.watermark;
  ctx.fillText("©LuxBro", bounding.width - 8, bounding.height - 6);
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
    ctx.fillText("LuxRS needs a year of trading history", bounding.width / 2, bounding.height / 2 + 10);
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
  for (const i of r.newHigh) if (inView(i) && r.rs[i] !== null) dot(ctx, x(i), y(r.rs[i]!), markR("rsNewHigh", 2.8), pal.rsNewHigh);
  for (const i of r.beforePrice) if (inView(i) && r.rs[i] !== null) dot(ctx, x(i), y(r.rs[i]!), markR("rsBefore", 4.4), pal.rsBefore);
  for (const i of r.bullCross) if (inView(i)) dot(ctx, x(i), bounding.height - 5, 2.6, pal.crossBull);
  for (const i of r.bearCross) if (inView(i)) dot(ctx, x(i), bounding.height - 5, 2.6, pal.crossBear);

  // Table: TS, MS, market vs stock change, RS new high, RS new high before price.
  const t = r.table;
  const tone = (v: Num) => (v === null ? pal.neutral : v > 10 ? pal.bull : v < -10 ? pal.bear : pal.neutral);
  const sym = (v: Num) => (v === null ? "" : v > 30 ? "▲▲ " : v > 10 ? "▲ " : v < -30 ? "▼▼ " : v < -10 ? "▼ " : "● ");
  const one = (v: Num) => (v === null ? "—" : v.toFixed(1));
  const ms = t.stock === null || t.market === null ? pal.neutral : t.stock - t.market > 0 ? pal.bull : t.stock - t.market < 0 ? pal.bear : pal.neutral;
  const cells: Cell[] = [
    { label: "TS", value: `${sym(t.ts)}${one(t.ts)}`, color: tone(t.ts) },
    { label: "MS", value: one(t.ms), color: tone(t.ms) },
    { label: "M/S", value: `${pct(t.market)} / ${pct(t.stock)}`, color: ms },
    { label: "RS NH", value: t.newHigh ? "✓" : "—", color: t.newHigh ? pal.bull : pal.neutral },
    { label: "RS > P", value: t.beforePrice ? "✓" : "—", color: t.beforePrice ? pal.bull : pal.neutral },
  ];
  drawTable(ctx, oneRow(cells), compact ? "top-left" : "top-right", bounding.width, bounding.height, pal, tableSize(compact), 0, compact);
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
  const w = Math.max(1, barSpace.gapBar);
  for (let i = Math.max(from, 0); i < Math.min(to, vol.length); i++) {
    if (!Number.isFinite(vol[i])) continue;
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
  drawTable(ctx, oneRow(cells), compact ? "top-left" : "top-right", bounding.width, bounding.height, pal, tableSize(compact));
  return true;
}

// ── Registration ─────────────────────────────────────────────────────────────

const get = (ind: { extendData: unknown }) => ind.extendData as Extend | undefined;

let registered = false;

export function registerLuxIndicators() {
  if (registered) return;
  registered = true;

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
