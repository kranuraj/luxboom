"use client";

import { shortDate } from "@/lib/dates";
import type { RtRow } from "@/lib/retest";

// The RT tab as a share image: the list as shown (timeframe and filters), one row per stock.
const W = 1080;
const PAD = 64;
const MAX_ROWS = 24;

type Input = { rows: RtRow[]; exchange: string; timeframeLabel: string; filterLabel: string; asOf: string };

const pct = (n: number | null) => (n == null || !Number.isFinite(n) ? "—" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(2)}%`);
const money = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export async function renderRtImage({ rows, exchange, timeframeLabel, filterLabel, asOf }: Input): Promise<Blob> {
  await document.fonts.ready;
  const sans = getComputedStyle(document.body).fontFamily || "Helvetica, Arial, sans-serif";
  const font = (size: number, weight = 500) => `${weight} ${size}px ${sans}`;
  const shown = rows.slice(0, MAX_ROWS);
  const rowH = 56;
  const top = 300;
  const H = top + shown.length * rowH + (rows.length > MAX_ROWS ? 40 : 0) + 140;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  // Brand: the logo (green dot, purple diamond) and the name.
  ctx.fillStyle = "#227728";
  ctx.beginPath();
  ctx.arc(PAD + 22, 72, 22, 0, Math.PI * 2);
  ctx.fill();
  const diamond = (r: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(PAD + 22, 72 - r);
    ctx.lineTo(PAD + 22 + r, 72);
    ctx.lineTo(PAD + 22, 72 + r);
    ctx.lineTo(PAD + 22 - r, 72);
    ctx.closePath();
    ctx.fill();
  };
  diamond(14, "#ffffff");
  diamond(10, "#9c27b0");
  ctx.fillStyle = "#0e1116";
  ctx.font = font(30, 700);
  ctx.fillText("LuxBoom", PAD + 56, 83);

  // Title: a teal triangle, as on the RT tab.
  ctx.fillStyle = "#0d9488";
  ctx.beginPath();
  ctx.moveTo(PAD + 16, 142);
  ctx.lineTo(PAD + 34, 174);
  ctx.lineTo(PAD - 2, 174);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#0e1116";
  ctx.font = font(56, 700);
  ctx.fillText("RT · Retests", PAD + 46, 178);
  ctx.fillStyle = "#626a78";
  ctx.font = font(24, 500);
  ctx.fillText(`${exchange} · ${timeframeLabel}${filterLabel ? ` · ${filterLabel}` : ""} · as of ${shortDate(asOf)}`, PAD, 222, W - PAD * 2);
  ctx.fillText("GD Breakouts back at the 10 / 20 EMA", PAD, 256);

  // Header.
  const col = { sym: PAD, status: PAD + 300, ema: PAD + 470, trigger: W - PAD - 220, stop: W - PAD };
  ctx.fillStyle = "#e6e8ec";
  ctx.fillRect(PAD, top - 12, W - PAD * 2, 1);
  shown.forEach((r, i) => {
    const y = top + i * rowH;
    const mid = y + rowH / 2;
    if (i % 2 === 1) {
      ctx.fillStyle = "#fafbfc";
      ctx.fillRect(PAD - 8, y, W - PAD * 2 + 16, rowH);
    }
    ctx.fillStyle = "#0e1116";
    ctx.font = font(23, 700);
    ctx.fillText(r.symbol, col.sym, mid + 8, 280);
    // Status pill.
    const bounced = r.status === "bounced";
    const label = bounced ? "Bounced" : "Retesting";
    ctx.font = font(16, 650);
    const pw = ctx.measureText(label).width + 22;
    ctx.fillStyle = bounced ? "#e6f5f3" : "#fff6d6";
    ctx.beginPath();
    ctx.roundRect(col.status, mid - 14, pw, 28, 14);
    ctx.fill();
    ctx.fillStyle = bounced ? "#0f6157" : "#7f5400";
    ctx.fillText(label, col.status + 11, mid + 6);
    ctx.fillStyle = "#626a78";
    ctx.font = font(18, 500);
    ctx.fillText(`${r.ema} EMA${r.insideCount ? ` · inside ×${r.insideCount}` : ""}`, col.ema, mid + 6);
    ctx.textAlign = "right";
    ctx.fillStyle = "#0e1116";
    ctx.font = font(20, 600);
    ctx.fillText(bounced || r.trigger == null ? "—" : money.format(r.trigger), col.trigger, mid + 7);
    ctx.fillText(r.stop == null ? "—" : money.format(r.stop), col.stop - 86, mid + 7);
    ctx.fillStyle = "#b22833";
    ctx.font = font(16, 600);
    ctx.fillText(pct(r.riskPct), col.stop, mid + 6);
    ctx.textAlign = "left";
  });
  const end = top + shown.length * rowH;
  ctx.fillStyle = "#626a78";
  ctx.font = font(16, 600);
  ctx.textAlign = "right";
  ctx.fillText("Trigger", col.trigger, top - 22);
  ctx.fillText("Stop", col.stop - 86, top - 22);
  ctx.textAlign = "left";
  if (rows.length > MAX_ROWS) {
    ctx.font = font(18, 500);
    ctx.fillText(`and ${rows.length - MAX_ROWS} more`, PAD, end + 30);
  }
  ctx.fillStyle = "#e6e8ec";
  ctx.fillRect(PAD, H - 120, W - PAD * 2, 1);
  ctx.fillStyle = "#626a78";
  ctx.font = font(18, 500);
  ctx.fillText("Retests of GD Breakouts, for study. Educational example only. Not investment advice", PAD, H - 78, W - PAD * 2);
  ctx.fillText("or a recommendation. Not registered with SEBI. Data: Yahoo Finance, may be delayed.", PAD, H - 50, W - PAD * 2);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't make the image."))), "image/png"));
}
