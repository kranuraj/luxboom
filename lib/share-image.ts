"use client";

import type { Exchange, SignalType } from "@/lib/types";

export type ShareStock = { symbol: string; ipo: boolean; shade: "dark" | "light" };

type Input = { type: SignalType; date: string; exchange: Exchange; stocks: ShareStock[] };

const W = 1080;
const PAD = 72;
const MAX_ITEMS = 99;

const C = {
  ink: "#0e1116",
  ink2: "#3d4452",
  ink3: "#626a78",
  rule: "#e6e8ec",
  green: "#227728",
  greenLight: "#81c784",
  purple: "#9c27b0",
  tint: "#f2f8f3",
  ipoInk: "#7f5400",
  ipoTint: "#fff6d6",
};

/** "Wed, 21 Oct 2026" */
function longDate(ymd: string) {
  const d = new Date(`${ymd}T00:00:00Z`);
  const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" }).format(d);
  return `${part({ weekday: "short" })}, ${part({ day: "numeric" })} ${part({ month: "short" })} ${part({ year: "numeric" })}`;
}

function logo(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  const r = size / 2;
  ctx.fillStyle = C.green;
  ctx.beginPath();
  ctx.arc(x + r, y + r, r, 0, Math.PI * 2);
  ctx.fill();
  diamond(ctx, x + r, y + r, r * 0.6, "#fff");
  diamond(ctx, x + r, y + r, r * 0.47, C.purple);
}

function diamond(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r, cy);
  ctx.closePath();
  ctx.fill();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** A share-ready PNG: the day's stocks for one signal, with a note about LuxBro's indicators. */
export async function renderShareImage({ type, date, exchange, stocks }: Input): Promise<Blob> {
  await document.fonts.ready;
  const family = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
  const font = (size: number, weight = 500) => `${weight} ${size}px ${family}`;

  const shown = stocks.length > MAX_ITEMS ? stocks.slice(0, MAX_ITEMS - 1) : stocks;
  const more = stocks.length - shown.length;
  const cells = shown.length + (more ? 1 : 0);
  const cols = cells <= 10 ? 1 : cells <= 36 ? 2 : 3;
  const rows = Math.ceil(cells / cols);
  const rowH = cols === 3 ? 52 : 58;
  const itemSize = cols === 3 ? 27 : 30;

  const listTop = 352;
  const listBottom = listTop + rows * rowH;
  const footTop = listBottom + 40;
  const footH = 168;
  const H = footTop + footH + 96;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.textBaseline = "alphabetic";

  // Background with a soft brand band across the top.
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, W, H);
  const band = ctx.createLinearGradient(0, 0, W, 0);
  band.addColorStop(0, "#a9dbb5");
  band.addColorStop(0.55, "#5fae7c");
  band.addColorStop(1, "#c7aee0");
  ctx.fillStyle = band;
  ctx.fillRect(0, 0, W, 10);
  const glow = ctx.createRadialGradient(W - 120, 40, 0, W - 120, 40, 420);
  glow.addColorStop(0, "rgba(199, 174, 224, 0.28)");
  glow.addColorStop(1, "rgba(199, 174, 224, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 10, W, 420);

  // Brand and exchange.
  logo(ctx, PAD, 64, 52);
  ctx.fillStyle = C.ink;
  ctx.font = font(34, 700);
  ctx.fillText("LuxBoom", PAD + 68, 102);
  ctx.font = font(24, 700);
  const exW = ctx.measureText(exchange).width + 40;
  roundRect(ctx, W - PAD - exW, 66, exW, 48, 24);
  ctx.fillStyle = C.ink;
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.fillText(exchange, W - PAD - exW + 20, 99);

  // Title and date.
  const isDot = type === "dot";
  if (isDot) {
    ctx.fillStyle = C.green;
    ctx.beginPath();
    ctx.arc(PAD + 16, 205, 16, 0, Math.PI * 2);
    ctx.fill();
  } else {
    diamond(ctx, PAD + 16, 205, 19, C.purple);
  }
  ctx.fillStyle = C.ink;
  ctx.font = font(58, 700);
  ctx.fillText(isDot ? "Green Dot" : "Purple Diamond", PAD + 52, 226);
  ctx.fillStyle = C.ink3;
  ctx.font = font(30, 500);
  ctx.fillText(`${longDate(date)}  ·  ${stocks.length} ${stocks.length === 1 ? "stock" : "stocks"}`, PAD, 282);

  ctx.fillStyle = C.rule;
  ctx.fillRect(PAD, 318, W - PAD * 2, 2);

  // The list, top to bottom then across.
  const colW = (W - PAD * 2) / cols;
  shown.forEach((s, i) => {
    const col = Math.floor(i / rows);
    const row = i % rows;
    const x = PAD + col * colW;
    const y = listTop + row * rowH + itemSize;
    if (isDot) {
      ctx.fillStyle = s.shade === "dark" ? C.green : C.greenLight;
      ctx.beginPath();
      ctx.arc(x + 8, y - itemSize * 0.34, 7, 0, Math.PI * 2);
      ctx.fill();
    } else {
      diamond(ctx, x + 8, y - itemSize * 0.34, 9, C.purple);
    }
    ctx.fillStyle = C.ink;
    ctx.font = font(itemSize, 650);
    ctx.fillText(s.symbol, x + 30, y);
    if (s.ipo) {
      const tx = x + 30 + ctx.measureText(s.symbol).width + 10;
      ctx.font = font(itemSize * 0.62, 700);
      const label = "(IPO)";
      const lw = ctx.measureText(label).width + 14;
      roundRect(ctx, tx, y - itemSize * 0.78, lw, itemSize * 0.92, 7);
      ctx.fillStyle = C.ipoTint;
      ctx.fill();
      ctx.fillStyle = C.ipoInk;
      ctx.fillText(label, tx + 7, y - itemSize * 0.12);
    }
  });
  if (more) {
    const i = shown.length;
    ctx.fillStyle = C.ink3;
    ctx.font = font(itemSize, 600);
    ctx.fillText(`+${more} more`, PAD + Math.floor(i / rows) * colW + 30, listTop + (i % rows) * rowH + itemSize);
  }

  // The indicators note.
  roundRect(ctx, PAD, footTop, W - PAD * 2, footH, 28);
  ctx.fillStyle = C.tint;
  ctx.fill();
  ctx.strokeStyle = "#d7ead9";
  ctx.lineWidth = 2;
  ctx.stroke();
  logo(ctx, PAD + 36, footTop + 40, 44);
  ctx.fillStyle = C.ink;
  ctx.font = font(30, 700);
  ctx.fillText("See these setups on your own chart", PAD + 100, footTop + 72);
  ctx.fillStyle = C.ink2;
  ctx.font = font(25, 500);
  ctx.fillText("LuxBro's 3 TradingView indicators", PAD + 100, footTop + 112);
  ctx.fillStyle = C.purple;
  ctx.font = font(25, 700);
  ctx.fillText("tradingview.com/u/luxbro", PAD + 100, footTop + 146);

  ctx.fillStyle = C.ink3;
  ctx.font = font(21, 500);
  ctx.fillText("Signals at the daily close. For education, not investment advice.", PAD, H - 44);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't make the image."))), "image/png"));
}
