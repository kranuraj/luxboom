"use client";

import { shortDate } from "@/lib/dates";
import { STATE_LABEL, type Theme, type ThemePeriod, type ThemeState } from "@/lib/themes";

// The Themes tab as a share image: the list as shown (period, sort, filter), one row per theme.
const W = 1080;
const PAD = 64;

const STATE: Record<ThemeState, { fill: string; ink: string }> = {
  emerging: { fill: "#f6eaf8", ink: "#7b1f8c" },
  leading: { fill: "#e8f3e9", ink: "#1d6522" },
  fading: { fill: "#fff6d6", ink: "#7f5400" },
  lagging: { fill: "#f1f2f5", ink: "#626a78" },
};

type Input = {
  themes: Theme[];
  period: ThemePeriod;
  periodLabel: string;
  sortLabel: string;
  asOf: string;
  nifty: number | null | undefined;
};

const pct = (n: number | null | undefined) =>
  n == null || !Number.isFinite(n) ? "—" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(2)}%`;

export async function renderThemesImage({ themes, period, periodLabel, sortLabel, asOf, nifty }: Input): Promise<Blob> {
  await document.fonts.ready;
  const sans = getComputedStyle(document.body).fontFamily || "Helvetica, Arial, sans-serif";
  const font = (size: number, weight = 500) => `${weight} ${size}px ${sans}`;

  const rowH = 52;
  const top = 300;
  const H = top + themes.length * rowH + 140;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  // Brand.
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

  // Title: an orange hexagon, as on the Themes tab.
  const hx = PAD + 16;
  const hy = 158;
  ctx.fillStyle = "#d9730d";
  ctx.beginPath();
  for (let k = 0; k < 6; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 3;
    ctx.lineTo(hx + 16 * Math.cos(a), hy + 16 * Math.sin(a));
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#0e1116";
  ctx.font = font(56, 700);
  ctx.fillText("Themes", PAD + 46, 178);
  ctx.fillStyle = "#626a78";
  ctx.font = font(24, 500);
  ctx.fillText(`NSE · ${periodLabel} · ${sortLabel} · as of ${shortDate(asOf)}`, PAD, 222);
  ctx.fillText(`Nifty 50 ${periodLabel}: ${pct(nifty)}`, PAD, 256);

  // Rows: rank, name, state, bar, return.
  const nameX = PAD + 56;
  const stateX = PAD + 360;
  const barX = PAD + 500;
  const barW = 300;
  const retX = W - PAD;
  const scale = Math.max(0.01, ...themes.map((t) => Math.abs(t.ret[period] ?? 0)));
  ctx.fillStyle = "#e6e8ec";
  ctx.fillRect(PAD, top - 12, W - PAD * 2, 1);
  themes.forEach((t, i) => {
    const y = top + i * rowH;
    const mid = y + rowH / 2;
    if (i % 2 === 1) {
      ctx.fillStyle = "#fafbfc";
      ctx.fillRect(PAD - 8, y, W - PAD * 2 + 16, rowH);
    }
    ctx.fillStyle = "#626a78";
    ctx.font = font(20, 600);
    ctx.fillText(`#${t.rank}`, PAD, mid + 7);
    if (t.rankW != null && t.rankW !== t.rank) {
      const up = t.rankW > t.rank;
      ctx.fillStyle = up ? "#227728" : "#b22833";
      ctx.font = font(15, 700);
      ctx.fillText(`${up ? "▲" : "▼"}${Math.abs(t.rankW - t.rank)}`, PAD, mid + 25);
    }
    ctx.fillStyle = "#0e1116";
    ctx.font = font(22, 650);
    ctx.fillText(t.name, nameX, mid + 8, stateX - nameX - 14);
    if (t.ignition?.on) {
      // Ignition: a small orange dot before the state.
      ctx.fillStyle = "#d9730d";
      ctx.beginPath();
      ctx.arc(stateX - 16, mid, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    const st = STATE[t.state];
    const label = STATE_LABEL[t.state];
    ctx.font = font(16, 650);
    const pw = ctx.measureText(label).width + 22;
    ctx.fillStyle = st.fill;
    ctx.beginPath();
    ctx.roundRect(stateX, mid - 14, pw, 28, 14);
    ctx.fill();
    ctx.fillStyle = st.ink;
    ctx.fillText(label, stateX + 11, mid + 6);
    // Diverging bar around the centre.
    ctx.fillStyle = "#eef0f3";
    ctx.beginPath();
    ctx.roundRect(barX, mid - 7, barW, 14, 7);
    ctx.fill();
    const v = t.ret[period] ?? 0;
    const w = Math.min(barW / 2, (Math.abs(v) / scale) * (barW / 2));
    ctx.fillStyle = v >= 0 ? "#2e9e48" : "#d64545";
    ctx.beginPath();
    ctx.roundRect(v >= 0 ? barX + barW / 2 : barX + barW / 2 - w, mid - 7, Math.max(2, w), 14, 4);
    ctx.fill();
    ctx.fillStyle = "#c9cdd4";
    ctx.fillRect(barX + barW / 2, mid - 11, 1, 22);
    ctx.textAlign = "right";
    ctx.fillStyle = v > 0 ? "#227728" : v < 0 ? "#b22833" : "#626a78";
    ctx.font = font(22, 700);
    ctx.fillText(pct(t.ret[period]), retX, mid + 8);
    ctx.textAlign = "left";
  });

  ctx.fillStyle = "#e6e8ec";
  ctx.fillRect(PAD, top + themes.length * rowH + 12, W - PAD * 2, 1);
  ctx.fillStyle = "#626a78";
  ctx.font = font(18, 500);
  ctx.fillText("Theme strength and rotation for study. Educational example only. Not investment advice", PAD, H - 78, W - PAD * 2);
  ctx.fillText("or a recommendation. Not registered with SEBI. Data: Yahoo Finance, may be delayed.", PAD, H - 50, W - PAD * 2);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't make the image."))), "image/png"));
}
