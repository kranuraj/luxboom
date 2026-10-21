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
  const style = getComputedStyle(document.body);
  const sans = style.fontFamily || "system-ui, sans-serif";
  // Canvas can't read CSS variables, so resolve the site's mono face through a throwaway element.
  const probe = document.createElement("span");
  probe.style.fontFamily = "var(--font-mono)";
  document.body.appendChild(probe);
  const mono = getComputedStyle(probe).fontFamily || "ui-monospace, monospace";
  probe.remove();
  const font = (size: number, weight = 500, family = sans) => `${weight} ${size}px ${family}`;

  const shown = stocks.length > MAX_ITEMS ? stocks.slice(0, MAX_ITEMS - 1) : stocks;
  const more = stocks.length - shown.length;
  const cells = shown.length + (more ? 1 : 0);
  const cols = cells <= 10 ? 1 : cells <= 36 ? 2 : 3;
  const rows = Math.ceil(cells / cols);
  const rowH = cols === 1 ? 66 : cols === 2 ? 60 : 54;
  const itemSize = cols === 3 ? 27 : 30;

  // Vertical rhythm, top to bottom.
  const headerY = 72; // brand row
  const rule1 = 156;
  const titleY = 252; // title baseline
  const dateY = 304;
  const rule2 = 352;
  const listTop = rule2 + 28;
  const listBottom = listTop + rows * rowH;
  const rule3 = listBottom + 32;
  const footY = rule3 + 64;
  const H = footY + 150;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, W, H);

  const rule = (y: number, color = C.rule) => {
    ctx.fillStyle = color;
    ctx.fillRect(PAD, y, W - PAD * 2, 2);
  };

  // Brand and exchange.
  logo(ctx, PAD, headerY, 48);
  ctx.fillStyle = C.ink;
  ctx.font = font(32, 700);
  ctx.fillText("LuxBoom", PAD + 64, headerY + 35);
  ctx.font = font(22, 700);
  const exText = exchange;
  const exW = ctx.measureText(exText).width + 36;
  roundRect(ctx, W - PAD - exW, headerY + 4, exW, 42, 21);
  ctx.strokeStyle = "#d3d7de";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = C.ink2;
  ctx.fillText(exText, W - PAD - exW + 18, headerY + 33);
  rule(rule1);

  // Title on the left, the count as a figure on the right.
  const isDot = type === "dot";
  if (isDot) {
    ctx.fillStyle = C.green;
    ctx.beginPath();
    ctx.arc(PAD + 15, titleY - 22, 15, 0, Math.PI * 2);
    ctx.fill();
  } else {
    diamond(ctx, PAD + 15, titleY - 22, 18, C.purple);
  }
  ctx.fillStyle = C.ink;
  ctx.font = font(62, 700);
  ctx.fillText(isDot ? "Green Dot" : "GD Breakout", PAD + 50, titleY);
  ctx.fillStyle = C.ink3;
  ctx.font = font(28, 500);
  ctx.fillText(longDate(date), PAD, dateY);

  ctx.textAlign = "right";
  ctx.fillStyle = C.ink;
  ctx.font = font(76, 600, mono);
  ctx.fillText(String(stocks.length), W - PAD, titleY + 4);
  ctx.fillStyle = C.ink3;
  ctx.font = font(24, 500);
  ctx.fillText(stocks.length === 1 ? "stock" : "stocks", W - PAD, dateY);
  ctx.textAlign = "left";
  rule(rule2);

  // The list, top to bottom then across. A single column gets hairlines between rows.
  const colW = (W - PAD * 2) / cols;
  shown.forEach((s, i) => {
    const col = Math.floor(i / rows);
    const row = i % rows;
    const x = PAD + col * colW;
    const y = listTop + row * rowH + rowH / 2 + itemSize * 0.36;
    const markY = y - itemSize * 0.36;
    if (isDot) {
      ctx.fillStyle = s.shade === "dark" ? C.green : C.greenLight;
      ctx.beginPath();
      ctx.arc(x + 8, markY, 7, 0, Math.PI * 2);
      ctx.fill();
    } else {
      diamond(ctx, x + 8, markY, 9, C.purple);
    }
    ctx.fillStyle = C.ink;
    ctx.font = font(itemSize, 650);
    ctx.fillText(s.symbol, x + 32, y);
    if (s.ipo) {
      const tx = x + 32 + ctx.measureText(s.symbol).width + 12;
      ctx.font = font(itemSize * 0.6, 700);
      const label = "IPO";
      const lw = ctx.measureText(label).width + 16;
      const lh = itemSize * 0.86;
      roundRect(ctx, tx, markY - lh / 2, lw, lh, 7);
      ctx.fillStyle = C.ipoTint;
      ctx.fill();
      ctx.fillStyle = C.ipoInk;
      ctx.fillText(label, tx + 8, markY + itemSize * 0.21);
    }
    if (cols === 1 && row < rows - 1) {
      ctx.fillStyle = "#f0f1f4";
      ctx.fillRect(x, listTop + (row + 1) * rowH, W - PAD * 2, 1.5);
    }
  });
  if (more) {
    const i = shown.length;
    ctx.fillStyle = C.ink3;
    ctx.font = font(itemSize, 600);
    ctx.fillText(`+${more} more`, PAD + Math.floor(i / rows) * colW + 32, listTop + (i % rows) * rowH + rowH / 2 + itemSize * 0.36);
  }

  // The indicators note, then the disclaimer.
  rule(rule3);
  ctx.fillStyle = C.ink;
  ctx.font = font(28, 650);
  ctx.fillText("See these setups on your own chart", PAD, footY);
  ctx.fillStyle = C.ink2;
  ctx.font = font(24, 500);
  const lead = "LuxBro's 3 TradingView indicators  ·  ";
  ctx.fillText(lead, PAD, footY + 42);
  const leadW = ctx.measureText(lead).width;
  ctx.fillStyle = C.purple;
  ctx.font = font(24, 650);
  ctx.fillText("tradingview.com/u/luxbro", PAD + leadW, footY + 42);

  ctx.fillStyle = C.ink3;
  ctx.font = font(19, 500);
  ctx.fillText("For education only. Not investment advice. Not a SEBI-registered adviser.", PAD, H - 48);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't make the image."))), "image/png"));
}
