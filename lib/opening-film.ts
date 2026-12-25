// The first opening, drawn live on a canvas: our logo lets the market out, everything circles around it, then
// three coins roll up and open into cards (breakouts, themes, charts), again and again until the member goes on.
// The words and the button are ordinary page text over it (components/Opening.tsx).

type C = CanvasRenderingContext2D;
/** The picture is drawn in its own units, 390 wide and 560 high, then fitted above the words. */
const W = 390;
export const ART_H = 560;
const CX = 195;
const CY = 290;
const BURST = 1.15;

/** When each headline shows (seconds): the first one also returns at the end of each round. */
export const SCENES = [
  { from: 1.7, to: 3.9 },
  { from: 4.3, to: 6.65 },
  { from: 7.05, to: 9.3 },
  { from: 9.7, to: 12.1 },
  { from: 12.6, to: 14.6 },
] as const;
/** The still picture, for people who ask for less motion. */
export const STILL = 3.4;
const ROUND_END = 14.6;
const ROUND = 10.7;
/** The story's own clock: after the first round it goes back to the circling, never to the start. */
export const storyTime = (t: number) => (t < ROUND_END ? t : 3.9 + ((t - ROUND_END) % ROUND));

const TAU = Math.PI * 2;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
const easeIn = (x: number) => x * x * x;
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
/** A spring from 0 to 1: `z` how much it is held back, `w` how fast. */
function spring(x: number, z = 0.55, w = 13) {
  if (x <= 0) return 0;
  const d = Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * x) * (Math.cos(w * d * x) + (z / d) * Math.sin(w * d * x));
}
const alpha = (hex: string, a: number) => hex + Math.round(clamp(a) * 255).toString(16).padStart(2, "0");
const blend = (a: string, b: string, k: number) =>
  "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");

const INK = "#0e1116";
let family = "sans-serif";
export const setFont = (f: string) => {
  family = f;
};

function glow(c: C, x: number, y: number, r: number, color: string, a: number) {
  if (a <= 0.004 || r <= 0) return;
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, alpha(color, a * Math.cos(((i / 6) * Math.PI) / 2) ** 2));
  c.fillStyle = g;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
}
function round(c: C, x: number, y: number, w: number, h: number, r: number) {
  const k = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  c.beginPath();
  c.moveTo(x + k, y);
  c.arcTo(x + w, y, x + w, y + h, k);
  c.arcTo(x + w, y + h, x, y + h, k);
  c.arcTo(x, y + h, x, y, k);
  c.arcTo(x, y, x + w, y, k);
  c.closePath();
}
function text(c: C, s: string, x: number, y: number, size: number, weight: number, color: string, align: CanvasTextAlign = "left") {
  c.fillStyle = color;
  c.font = `${weight} ${size}px ${family}`;
  c.textAlign = align;
  c.fillText(s, x, y);
}

// ── Coins ──

type Kind = "gem" | "dot" | "star" | "rupee" | "bars" | "candle" | "bell" | "tri" | "target" | "flame" | "arrow" | "pie";
const COLORS: Record<Kind, [string, string]> = {
  gem: ["#8b46ff", "#5a1fc0"],
  dot: ["#22b35e", "#0f7a3c"],
  star: ["#3b82f6", "#1d4fbf"],
  rupee: ["#ffc83d", "#d68f0a"],
  bars: ["#12a594", "#0a6f63"],
  candle: ["#1c212b", "#000000"],
  bell: ["#ff6b57", "#c33a28"],
  tri: ["#0aa5c9", "#067089"],
  target: ["#f43f7a", "#b01f50"],
  flame: ["#ff8a2b", "#c95a08"],
  arrow: ["#84c41c", "#567f0c"],
  pie: ["#5b5bf0", "#3735ac"],
};
const SYMBOLS: Record<Kind, (c: C, r: number, t: number) => void> = {
  gem(c, r) {
    c.beginPath();
    c.moveTo(0, -r);
    c.lineTo(r, 0);
    c.lineTo(0, r);
    c.lineTo(-r, 0);
    c.fill();
    c.fillStyle = "#7c3aed40";
    c.beginPath();
    c.moveTo(0, -r);
    c.lineTo(r, 0);
    c.lineTo(0, 0);
    c.fill();
  },
  dot(c, r) {
    c.beginPath();
    c.arc(0, 0, r * 0.72, 0, TAU);
    c.fill();
  },
  star(c, r) {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -TAU / 4 + (i * TAU) / 10;
      const q = i % 2 ? r * 0.5 : r * 1.08;
      c.lineTo(Math.cos(a) * q, Math.sin(a) * q);
    }
    c.fill();
  },
  rupee(c, r) {
    c.strokeStyle = "#8a5200";
    c.lineWidth = r * 0.24;
    c.beginPath();
    c.moveTo(-r * 0.55, -r * 0.78);
    c.lineTo(r * 0.58, -r * 0.78);
    c.moveTo(-r * 0.55, -r * 0.3);
    c.lineTo(r * 0.58, -r * 0.3);
    c.moveTo(-r * 0.5, -r * 0.78);
    c.bezierCurveTo(r * 0.45, -r * 0.8, r * 0.45, r * 0.18, -r * 0.5, r * 0.16);
    c.lineTo(r * 0.32, r * 0.86);
    c.stroke();
  },
  bars(c, r) {
    for (const [x, h] of [[-0.66, 0.5], [-0.12, 0.95], [0.42, 1.5]]) {
      round(c, x * r, (0.76 - h) * r, r * 0.36, h * r, r * 0.12);
      c.fill();
    }
  },
  candle(c, r) {
    for (const [x, y, h] of [[-0.62, -0.1, 0.7], [-0.1, -0.5, 0.8], [0.42, -0.85, 0.9]]) {
      round(c, x * r, y * r, r * 0.34, h * r, r * 0.1);
      c.fill();
      c.fillRect((x + 0.13) * r, (y - 0.26) * r, r * 0.08, (h + 0.52) * r);
    }
  },
  bell(c, r, t) {
    c.rotate(Math.sin(t * 9) * 0.14);
    c.beginPath();
    c.moveTo(-r * 0.9, r * 0.5);
    c.bezierCurveTo(-r * 0.6, r * 0.22, -r * 0.62, -r * 0.1, -r * 0.6, -r * 0.3);
    c.bezierCurveTo(-r * 0.56, -r * 0.74, -r * 0.3, -r * 0.94, 0, -r * 0.94);
    c.bezierCurveTo(r * 0.3, -r * 0.94, r * 0.56, -r * 0.74, r * 0.6, -r * 0.3);
    c.bezierCurveTo(r * 0.62, -r * 0.1, r * 0.6, r * 0.22, r * 0.9, r * 0.5);
    c.closePath();
    c.fill();
    c.beginPath();
    c.arc(0, r * 0.66, r * 0.27, 0, Math.PI);
    c.fill();
  },
  tri(c, r) {
    c.lineWidth = r * 0.2;
    c.beginPath();
    c.moveTo(0, -r * 0.72);
    c.lineTo(r * 0.72, r * 0.56);
    c.lineTo(-r * 0.72, r * 0.56);
    c.closePath();
    c.fill();
    c.stroke();
  },
  target(c, r) {
    c.lineWidth = r * 0.24;
    c.beginPath();
    c.arc(0, 0, r * 0.84, 0, TAU);
    c.stroke();
    c.beginPath();
    c.arc(0, 0, r * 0.36, 0, TAU);
    c.fill();
  },
  flame(c, r, t) {
    const s = Math.sin(t * 7) * r * 0.07;
    c.beginPath();
    c.moveTo(r * 0.06 + s, -r * 1.06);
    c.bezierCurveTo(r * 0.3, -r * 0.5, r * 0.86, -r * 0.24, r * 0.76, r * 0.36);
    c.bezierCurveTo(r * 0.66, r * 1.16, -r * 0.66, r * 1.16, -r * 0.76, r * 0.36);
    c.bezierCurveTo(-r * 0.8, -r * 0.04, -r * 0.52, -r * 0.28, -r * 0.42, -r * 0.5);
    c.bezierCurveTo(-r * 0.26, -r * 0.3, -r * 0.2, -r * 0.2, -r * 0.12, -r * 0.16);
    c.bezierCurveTo(r * 0.02, -r * 0.46, r * 0.02, -r * 0.8, r * 0.06 + s, -r * 1.06);
    c.fill();
    c.fillStyle = "#ff8a2b";
    c.beginPath();
    c.ellipse(0, r * 0.52, r * 0.28, r * 0.36, 0, 0, TAU);
    c.fill();
  },
  arrow(c, r) {
    c.lineWidth = r * 0.28;
    c.beginPath();
    c.moveTo(-r * 0.86, r * 0.56);
    c.lineTo(-r * 0.22, -r * 0.08);
    c.lineTo(r * 0.16, r * 0.28);
    c.lineTo(r * 0.8, -r * 0.52);
    c.moveTo(r * 0.24, -r * 0.6);
    c.lineTo(r * 0.82, -r * 0.56);
    c.lineTo(r * 0.8, r * 0.04);
    c.stroke();
  },
  pie(c, r) {
    c.beginPath();
    c.moveTo(-r * 0.1, r * 0.1);
    c.arc(-r * 0.1, r * 0.1, r * 0.86, 0, TAU * 0.75);
    c.closePath();
    c.fill();
    c.fillStyle = "#ffffffb8";
    c.beginPath();
    c.moveTo(r * 0.12, -r * 0.12);
    c.arc(r * 0.12, -r * 0.12, r * 0.86, -TAU / 4, 0);
    c.closePath();
    c.fill();
  },
};

/** One soft shadow, drawn once and reused: blurring each coin on every frame is too slow for older phones. */
let shade: HTMLCanvasElement | null = null;
function shadow(c: C, x: number, y: number, r: number, a: number) {
  if (!shade) {
    shade = document.createElement("canvas");
    shade.width = shade.height = 128;
    glow(shade.getContext("2d")!, 64, 64, 64, "#1a103a", 1);
  }
  const keep = c.globalAlpha;
  c.globalAlpha = keep * a;
  c.drawImage(shade, x - r, y - r, 2 * r, 2 * r);
  c.globalAlpha = keep;
}

/** A thick coin; `turn` is how far it has spun. */
function coin(c: C, kind: Kind, x: number, y: number, r: number, turn: number, tilt: number, t: number) {
  if (r <= 0.5) return;
  const cos = Math.cos(turn);
  const w = Math.max(0.02, Math.abs(cos));
  const edge = (cos > 0 ? -1 : 1) * r * 0.26 * Math.sin(turn);
  const [face, side] = COLORS[kind];
  c.save();
  c.translate(x, y);
  shadow(c, 0, r * 0.36, r * 1.62, 0.3 * (0.4 + 0.6 * w));
  c.rotate(tilt);
  c.fillStyle = side;
  c.beginPath();
  c.ellipse(edge / 2, 0, r * w, r, 0, 0, TAU);
  c.fill();
  c.fillRect(Math.min(-edge / 2, edge / 2), -r, Math.abs(edge), 2 * r);
  c.translate(-edge / 2, 0);
  c.scale(w, 1);
  const g = c.createLinearGradient(-r, -r, r * 0.7, r);
  g.addColorStop(0, blend(face, "#ffffff", 0.38));
  g.addColorStop(0.5, face);
  g.addColorStop(1, blend(face, side, 0.55));
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.fill();
  c.strokeStyle = "#ffffff66";
  c.lineWidth = r * 0.05;
  c.beginPath();
  c.arc(0, 0, r * 0.86, 0, TAU);
  c.stroke();
  c.fillStyle = c.strokeStyle = "#ffffff";
  c.lineCap = c.lineJoin = "round";
  SYMBOLS[kind](c, r * 0.46, t);
  c.restore();
}

function logo(c: C, x: number, y: number, r: number, turn: number, sx: number, sy: number) {
  if (r <= 0) return;
  c.save();
  c.translate(x, y);
  c.scale(sx, sy);
  c.fillStyle = INK;
  c.beginPath();
  c.arc(0, 0, r, 0, TAU);
  c.fill();
  const d = r * 0.55;
  const w = d * Math.cos(turn);
  c.fillStyle = "#fff";
  c.beginPath();
  c.moveTo(0, -d);
  c.lineTo(w, 0);
  c.lineTo(0, d);
  c.lineTo(-w, 0);
  c.fill();
  c.restore();
}

// ── The circling market: [ring, coin, place on the ring, size] ──

const RINGS = [92, 158, 226];
const SPEEDS = [0.34, -0.2, 0.14];
const AROUND: [number, Kind, number, number][] = [
  [0, "gem", 0.1, 23], [0, "candle", 0.43, 20], [0, "dot", 0.76, 18],
  [1, "rupee", 0.02, 25], [1, "target", 0.18, 19], [1, "star", 0.35, 21], [1, "bars", 0.52, 23], [1, "flame", 0.68, 20], [1, "bell", 0.85, 21],
  [2, "tri", 0.09, 17], [2, "arrow", 0.3, 19], [2, "gem", 0.46, 15], [2, "rupee", 0.62, 17], [2, "pie", 0.8, 19], [2, "dot", 0.94, 12],
];
function circling(c: C, p: number, t: number, a: number, zoom: number) {
  if (a <= 0) return;
  const k = p - BURST;
  c.save();
  c.globalAlpha = a;
  c.translate(CX, CY);
  c.scale(zoom, zoom);
  c.translate(-CX, -CY);
  c.strokeStyle = "#ffffff";
  c.lineWidth = 1.6;
  RINGS.forEach((r, i) => {
    c.beginPath();
    c.arc(CX, CY, Math.max(0, r * spring(k - 0.05 * i, 0.6, 9)), 0, TAU);
    c.stroke();
  });
  AROUND.forEach(([ring, kind, at, size], i) => {
    const d = k - 0.018 * i;
    if (d <= 0) return;
    const out = spring(d, 0.52, 8.6);
    const q = at * TAU + SPEEDS[ring] * t * 1.3 + (1 - Math.min(1, out)) * 2.6;
    const spin = (1 - easeOut(clamp(d / 1.5))) * 11;
    coin(c, kind, CX + Math.cos(q) * RINGS[ring] * out, CY + Math.sin(q) * RINGS[ring] * out, size * clamp(out * 1.05, 0, 1.25), spin + Math.sin(t * 1.5 + i * 1.7) * 0.42, -0.12 + Math.sin(i * 3) * 0.16, t);
  });
  c.restore();
}

// ── The three cards (320 × 270) ──

const CANDLES = [[18, 24], [24, 20], [20, 30], [30, 38], [38, 33], [33, 41], [41, 38], [38, 45], [45, 42], [42, 47], [47, 44], [44, 49]];
const LINE = [0, 3, 5, 2, 6, 1, 4, 6, 2, 5, 0, 3, 6, 4, 1, 5, 2, 6, 3, 0, 4, 1, 5, 2, 6, 3, 5, 0, 2, 4, 6, 1, 3, 5, 2, 4, 0, 3, 5, 6].map((n, i) => [20 + i * 7.2, 196 - i * 2.5 - Math.sin(i * 0.55) * 17 - n] as const);

const CARDS: ((c: C, t: number) => void)[] = [
  (c, t) => {
    text(c, "Breakouts today", 24, 40, 17, 650, INK);
    text(c, String(Math.round(3 * easeOut(seg(t, 0.3, 0.8)))), 23, 84, 42, 700, "#7c3aed");
    const y = (v: number) => 232 - v * 1.75;
    c.strokeStyle = "#ddd6ee";
    c.lineWidth = 1.5;
    c.setLineDash([5, 5]);
    c.beginPath();
    c.moveTo(24, y(50));
    c.lineTo(24 + 272 * easeOut(seg(t, 0.35, 0.9)), y(50));
    c.stroke();
    c.setLineDash([]);
    CANDLES.forEach(([o, l], i) => {
      const p = spring(t - 0.25 - i * 0.045, 0.6, 15);
      if (p <= 0) return;
      const x = 36 + i * 19.5;
      const h = Math.abs(l - o) * 1.75;
      const mid = y(Math.max(o, l)) + h / 2;
      c.fillStyle = l >= o ? "#19a45a" : "#e5505c";
      c.fillRect(x - 0.8, mid - (h / 2 + 7) * p, 1.6, (h + 14) * p);
      round(c, x - 5, mid - (h / 2) * p, 10, h * p, 3);
      c.fill();
    });
    const up = spring(t - 1.05, 0.5, 11);
    if (up <= 0) return;
    const h = 74 * up;
    const x = 36 + 12 * 19.5;
    const base = y(48);
    glow(c, x, base - h / 2, 70, "#a855f7", 0.35 * clamp(up));
    c.fillStyle = "#7c3aed";
    c.fillRect(x - 0.9, base - h - 9 * up, 1.8, h + 16 * up);
    round(c, x - 6, base - h, 12, h, 3.5);
    c.fill();
    const m = 9 * Math.max(0, spring(t - 1.35, 0.45, 13));
    const my = base - h - 28;
    c.beginPath();
    c.moveTo(x, my - m);
    c.lineTo(x + m, my);
    c.lineTo(x, my + m);
    c.lineTo(x - m, my);
    c.fill();
    const w = seg(t, 1.35, 2);
    if (w > 0 && w < 1) {
      c.strokeStyle = alpha("#7c3aed", 1 - w);
      c.lineWidth = 2;
      c.beginPath();
      c.arc(x, my, 8 + 34 * easeOut(w), 0, TAU);
      c.stroke();
    }
  },
  (c, t) => {
    text(c, "Leading themes", 24, 40, 17, 650, INK);
    ([["FMCG", 1.66, 1], ["Capital Goods", 1.55, 0.88], ["Chemicals", 0.98, 0.62], ["Oil & Gas", 0.88, 0.5]] as const).forEach(([name, v, w], i) => {
      const p = spring(t - 0.25 - i * 0.09, 0.72, 10);
      const y = 62 + i * 50;
      const keep = c.globalAlpha;
      c.globalAlpha = keep * clamp(p * 1.4);
      c.fillStyle = "#eff3f1";
      round(c, 20, y, 280, 42, 14);
      c.fill();
      const g = c.createLinearGradient(20, 0, 300, 0);
      g.addColorStop(0, "#c9f2dc");
      g.addColorStop(1, "#6fdba3");
      c.fillStyle = g;
      round(c, 20, y, Math.max(28, 280 * w * p), 42, 14);
      c.fill();
      text(c, name, 36, y + 27, 15.5, 600, INK);
      text(c, `+${(v * easeOut(seg(t, 0.3 + i * 0.09, 1.1 + i * 0.09))).toFixed(2)}%`, 288, y + 27, 15.5, 650, "#0b5d3b", "right");
      c.globalAlpha = keep;
    });
  },
  (c, t) => {
    text(c, "Your chart", 24, 40, 17, 650, INK);
    const n = Math.floor(39 * ease(seg(t, 0.2, 1)));
    const trace = () => {
      c.beginPath();
      for (let i = 0; i <= n; i++) c.lineTo(LINE[i][0], LINE[i][1]);
    };
    trace();
    c.lineTo(LINE[n][0], 252);
    c.lineTo(20, 252);
    const g = c.createLinearGradient(0, 70, 0, 250);
    g.addColorStop(0, "#ff8a4a55");
    g.addColorStop(1, "#ff8a4a00");
    c.fillStyle = g;
    c.fill();
    trace();
    c.strokeStyle = "#f0692b";
    c.lineWidth = 3;
    c.lineCap = c.lineJoin = "round";
    c.stroke();
    const d = ease(seg(t, 0.9, 1.5));
    if (d > 0) {
      const end: [number, number] = [24 + 262 * d, 224 - 104 * d];
      c.strokeStyle = "#2563eb";
      c.beginPath();
      c.moveTo(24, 224);
      c.lineTo(...end);
      c.stroke();
      c.lineWidth = 2.5;
      c.fillStyle = "#fff";
      for (const p of [[24, 224], end]) {
        c.beginPath();
        c.arc(p[0], p[1], 5.5, 0, TAU);
        c.fill();
        c.stroke();
      }
    }
    const z = spring(t - 1.6, 0.5, 12);
    if (z <= 0) return;
    c.save();
    c.translate(92, 86);
    c.scale(z, z);
    shadow(c, 0, 8, 74, 0.25);
    c.fillStyle = INK;
    round(c, -64, -19, 128, 38, 19);
    c.fill();
    text(c, "Alert set", 10, 5.5, 14.5, 600, "#fff", "center");
    c.translate(-44, 0);
    SYMBOLS.bell(c, 8, t);
    c.restore();
  },
];
const FEATURES: [number, number, Kind][] = [[4, 6.75, "gem"], [6.75, 9.4, "bars"], [9.4, 12.2, "candle"]];
const BACK = 12.2;

function feature(c: C, p: number, t: number, i: number) {
  const [from, to, kind] = FEATURES[i];
  if (p < from || p > to + 0.6) return;
  const open = spring(p - from - 0.08, 0.68, 9);
  const gone = easeIn(seg(p, to - 0.12, to + 0.3));
  c.save();
  c.globalAlpha = clamp((p - from - 0.08) / 0.22);
  c.translate(W / 2 - gone * 430, 341 + mix(-70, 0, open) + gone * 30);
  c.rotate(-gone * 0.16);
  c.translate(0, -135);
  c.scale(mix(0.35, 1, open), mix(0.2, 1, open));
  c.translate(-160, 0);
  c.save();
  c.shadowColor = "#1a103a38";
  c.shadowBlur = 60;
  c.shadowOffsetY = 34;
  c.fillStyle = "#fff";
  round(c, 0, 0, 320, 270, 32);
  c.fill();
  c.restore();
  round(c, 0, 0, 320, 270, 32);
  c.clip();
  CARDS[i](c, p - from - 0.15);
  c.restore();
  const roll = easeOut(seg(p, from, from + 0.75));
  const off = ease(seg(p, to - 0.15, to + 0.35));
  const at = -Math.PI / 2 + (1 - roll) * 1.15 - off * 1.15;
  coin(c, kind, W / 2 + Math.cos(at) * 400, 570 + Math.sin(at) * 400, mix(24, 36, roll), (1 - easeOut(seg(p, from, from + 1.15))) * 13 - off * 7, 0, t);
}

const TINTS = [
  ["#b48cff", "#7fb6ff", "#ffb08a", "#7fe0b5"],
  ["#a46bff", "#c9a5ff", "#ff9ecb", "#8fa8ff"],
  ["#4ccf8c", "#8fe6c0", "#c9ea7a", "#6fd8c9"],
  ["#ff9a62", "#ffc46b", "#ff9fb4", "#8db8ff"],
];
const THROWN: [Kind, number, number][] = [["rupee", -0.6, -0.9], ["gem", 0.95, -0.35], ["dot", -0.85, 0.65], ["star", 0.55, 1], ["flame", 0.1, 0.85]];

/** One frame, `t` seconds in. `scale` and `top` place the picture on a screen of `w` × `h` (CSS pixels). */
export function drawFilm(c: C, t: number, w: number, h: number, scale: number, top: number) {
  const p = storyTime(t);
  c.fillStyle = "#fff";
  c.fillRect(0, 0, w, h);
  const left = (w - W * scale) / 2;
  const startY = (h / 2 - top) / scale; // the logo first appears in the middle of the screen
  const flood = ease(seg(p, BURST - 0.02, BURST + 0.75));
  if (flood > 0) {
    c.save();
    c.beginPath();
    c.arc(w / 2, top + mix(startY, CY, flood) * scale, flood * Math.hypot(w, h), 0, TAU);
    c.clip();
    c.fillStyle = "#fbf9ff";
    c.fillRect(0, 0, w, h);
    const shown = [0, ...FEATURES.map(([a, b]) => ease(seg(p, a - 0.1, a + 0.6)) * (1 - ease(seg(p, b - 0.1, b + 0.6))))];
    shown[0] = 1 - clamp(shown[1] + shown[2] + shown[3]);
    const big = Math.max(w, h) / 844;
    const x = (v: number) => (v / 390) * w;
    const y = (v: number) => (v / 844) * h;
    const sway = (s: number, o: number) => Math.sin(t * s + o) * 30 * big;
    shown.forEach((a, i) => {
      if (a <= 0) return;
      const [m, n, o, q] = TINTS[i];
      glow(c, x(60) + sway(0.6, 0), y(110) + sway(0.5, 1), 330 * big, n, 0.46 * a);
      glow(c, x(345) + sway(0.5, 2), y(170) + sway(0.7, 0), 300 * big, o, 0.42 * a);
      glow(c, x(190) + sway(0.4, 4), y(430), 330 * big, m, 0.32 * a);
      glow(c, x(40), y(560) + sway(0.6, 3), 280 * big, q, 0.34 * a);
    });
    c.restore();
  }

  c.save();
  c.translate(left, top);
  c.scale(scale, scale);
  const away = ease(seg(p, FEATURES[0][0] - 0.15, FEATURES[0][0] + 0.6)) * (1 - ease(seg(p, BACK - 0.1, BACK + 0.75)));
  if (away > 0) {
    c.strokeStyle = alpha("#ffffff", 0.8 * away);
    c.lineWidth = 2;
    for (const r of [250, 330, 410]) {
      c.beginPath();
      c.arc(W / 2, 570, r * mix(0.8, 1, away), 0, TAU);
      c.stroke();
    }
  }
  circling(c, p, t, 1 - away, 1 + away * 1.5);

  // The logo: pops in, turns once, squeezes down and lets go; then it sits in the middle of the rings.
  if (away < 1) {
    const pop = spring(p - 0.08, 0.5, 13);
    const squeeze = ease(seg(p, 0.86, 1.08)) * (1 - seg(p, 1.08, 1.2));
    const move = spring(p - BURST, 0.62, 9);
    const y = mix(startY, CY, move);
    const halo = 62 * (1 + 0.12 * Math.sin(t * 7)) * (1 - squeeze * 0.35) * clamp(pop);
    const lit = seg(p, 0.12, 0.5) * (1 - seg(p, BURST, BURST + 0.6) * 0.72);
    c.save();
    c.globalAlpha = 1 - away;
    ["#a855f7", "#ff5fa2", "#4f8dff", "#34d399"].forEach((color, i) => {
      const q = t * 2.4 + (i * TAU) / 4;
      glow(c, CX + Math.cos(q) * halo * 0.42, y + Math.sin(q) * halo * 0.42, halo * 1.25, color, 0.62 * lit);
    });
    logo(c, CX, y, mix(44, 37, clamp(move)) * pop * (1 - squeeze * 0.22) * (1 + away * 1.5), p < BURST ? (1 - easeOut(seg(p, 0.2, 0.95))) * Math.PI : 0, 1 + squeeze * 0.1, 1 - squeeze * 0.08);
    c.restore();
  }

  // Letting go: a ring runs out, and five coins fly past the camera.
  const wave = seg(p, BURST, BURST + 0.6);
  if (wave > 0 && wave < 1) {
    c.strokeStyle = alpha("#a855f7", (1 - wave) * 0.5);
    c.lineWidth = 10 * (1 - wave);
    c.beginPath();
    c.arc(CX, startY - 40, 44 + easeOut(wave) * 330, 0, TAU);
    c.stroke();
  }
  THROWN.forEach(([kind, dx, dy], i) => {
    const k = seg(p, BURST + i * 0.025, BURST + 0.85 + i * 0.05);
    if (k <= 0 || k >= 1) return;
    const e = k * k * 0.75 + k * 0.25;
    coin(c, kind, CX + dx * e * Math.max(420, (w / scale) * 0.6), startY - 40 + dy * e * 560, 8 + e * 92, k * 9 + i, i, t);
  });
  FEATURES.forEach((_, i) => feature(c, p, t, i));
  c.restore();
}
