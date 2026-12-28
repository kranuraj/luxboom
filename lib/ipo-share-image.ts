"use client";

import { shortDate } from "@/lib/dates";
import { crore, type Health, type IpoScore, times } from "@/lib/ipo";

// One IPO's whole page as a picture: every card the page shows, in the same order.
const W = 1080;
const PAD = 56;
const INNER = W - PAD * 2;

export type IpoImage = {
  name: string;
  kind: string;
  today: string;
  facts: [string, string, string?][];
  health: Health | null;
  score: IpoScore | null;
  sme: boolean;
  bids: [string, number][];
  bidsTitle: string;
  size: [number, number] | null;
  fin: { y: number[]; sales: number[]; profit: number[] } | null;
  more: [string, string, string?][];
};

const C = { ink: "#0e1116", ink2: "#3d4452", ink3: "#626a78", rule: "#e6e8ec", violet: "#6d3fd1", teal: "#0d9488", bar: "#c3b1ee", down: "#b22833", up: "#1a7f37" };

export async function renderIpoImage(d: IpoImage): Promise<Blob> {
  await document.fonts.ready;
  const sans = getComputedStyle(document.body).fontFamily || "Helvetica, Arial, sans-serif";
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = 10;
  // Once to find how tall it comes out, once to draw it.
  const end = draw(canvas.getContext("2d")!, d, sans);
  canvas.height = end;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, end);
  draw(ctx, d, sans);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't make the image."))), "image/png"));
}

function draw(ctx: CanvasRenderingContext2D, d: IpoImage, sans: string): number {
  let y = 0;
  const text = (s: string, x: number, at: number, size: number, weight = 500, color = C.ink, align: CanvasTextAlign = "left", max?: number) => {
    ctx.font = `${weight} ${size}px ${sans}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(s, x, at, max);
  };
  /** Wrapped text; moves `y` past it. */
  const para = (s: string, size: number, color = C.ink3, x = PAD, width = INNER) => {
    ctx.font = `500 ${size}px ${sans}`;
    let line = "";
    const out: string[] = [];
    for (const word of s.split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > width) (out.push(line), (line = word));
      else line = next;
    }
    if (line) out.push(line);
    for (const l of out) {
      y += size * 1.4;
      text(l, x, y, size, 500, color);
    }
  };
  const box = (x: number, at: number, w: number, h: number, r: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, at, w, h, r);
    ctx.fill();
  };
  const section = (title: string) => {
    y += 40;
    ctx.fillStyle = C.rule;
    ctx.fillRect(PAD, y, INNER, 2);
    y += 52;
    text(title, PAD, y, 30, 700);
    y += 10;
  };
  const steps = (n: number) => {
    y += 72;
    text(String(n), PAD, y, 68, 700);
    const w = ctx.measureText(String(n)).width;
    text("out of 10", PAD + w + 14, y, 26, 500, C.ink3);
    y += 22;
    const each = (INNER - 9 * 8) / 10;
    for (let k = 0; k < 10; k++) box(PAD + k * (each + 8), y, each, 14, 7, k < n ? C.violet : C.rule);
    y += 14;
  };
  const row = (label: string, value: string, note?: string) => {
    y += 40;
    text(label, PAD, y, 24, 500, C.ink2, "left", INNER - 260);
    text(value, W - PAD, y, 26, 650, C.ink, "right", 260);
    if (note) para(note, 19);
    y += 8;
  };

  // Brand, then the company.
  box(PAD, 44, 44, 44, 22, C.ink);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(PAD + 22, 53.5);
  ctx.lineTo(PAD + 34.5, 66);
  ctx.lineTo(PAD + 22, 78.5);
  ctx.lineTo(PAD + 9.5, 66);
  ctx.closePath();
  ctx.fill();
  text("LuxBoom", PAD + 56, 77, 30, 700);
  text(`IPO report · ${shortDate(d.today)}`, W - PAD, 77, 22, 500, C.ink3, "right");
  y = 120;
  para(d.name, 46, C.ink);
  para(d.kind, 24);

  y += 24;
  for (let k = 0; k < d.facts.length; k += 2) {
    d.facts.slice(k, k + 2).forEach(([label, value, note], col) => {
      const x = PAD + col * (INNER / 2);
      text(label, x, y + 26, 20, 500, C.ink3);
      text(value, x, y + 60, 30, 700, C.ink, "left", INNER / 2 - 20);
      if (note) text(note, x, y + 88, 19, 500, C.ink3, "left", INNER / 2 - 20);
    });
    y += 110;
  }

  if (d.health && d.health.checks.length) {
    section("Company health");
    if (d.health.score === null) para("Too few figures could be read to give a score.", 24, C.ink2);
    else steps(d.health.score);
    y += 12;
    for (const c of d.health.checks) {
      y += 42;
      const [mark, color] = c.got === c.of ? ["✓", C.up] : c.got ? ["–", C.ink3] : ["✕", C.down];
      text(mark, PAD, y, 26, 700, color);
      text(c.name, PAD + 44, y, 25, 650);
      text(`${c.got}/${c.of}`, W - PAD, y, 25, 650, C.ink, "right");
      para(c.says, 20, C.ink3, PAD + 44, INNER - 120);
    }
    y += 10;
    para(`${d.health.skipped.length ? `Not counted, as no figure could be read: ${d.health.skipped.join(", ").toLowerCase()}. ` : ""}This describes the company from its prospectus. It does not predict the price: on past main-board IPOs these figures did not tell which ones rose.`, 19);
  }

  if (d.score) {
    section("Demand score");
    const s = d.score;
    if (s.waits) para("Comes on the last day of bidding, when large investors place most of their bids.", 24, C.ink2);
    else {
      steps(s.score);
      y += 12;
      para(`${s.up} of ${s.of} ${d.sme ? "SME" : "main-board"} IPOs like this in 2025 and 2026 closed their first day higher. The typical first-day move was ${s.move > 0 ? "+" : "−"}${Math.abs(s.move)}%${s.fell ? `, and ${s.fell} fell more than 10%` : ""}.`, 24, C.ink2);
      para(`${s.final ? "" : "Bids are still coming in, so this can change. "}It speaks of the first day only.`, 19);
    }
  }

  if (d.bids.length) {
    section(d.bidsTitle);
    for (const [who, n] of d.bids) row(who, times(n));
  }

  if (d.size) {
    section("Where the money goes");
    row("Issue size", crore(d.size[0] + d.size[1]));
    row("To the company", crore(d.size[0]));
    row("To holders selling", crore(d.size[1]));
  }

  if (d.fin) {
    section("Sales and profit");
    const half = (INNER - 40) / 2;
    const top = y + 8;
    ([["Sales", d.fin.sales], ["Profit after tax", d.fin.profit]] as const).forEach(([label, v], side) => {
      const left = PAD + side * (half + 40);
      text(label, left, top + 26, 22, 650, C.ink2);
      const most = Math.max(...v.map(Math.abs)) || 1;
      const floor = top + 216;
      v.forEach((n, k) => {
        const mid = left + (half / 3) * (k + 0.5);
        const h = Math.max(4, (Math.abs(n) / most) * 130);
        box(mid - 45, floor - h, 90, h, 10, n < 0 ? C.down : C.bar);
        text(crore(n), mid, floor - h - 12, 21, 650, n < 0 ? C.down : C.ink, "center", half / 3);
        text(`FY${String(d.fin!.y[k]).slice(2)}`, mid, floor + 30, 19, 500, C.ink3, "center");
      });
    });
    y = top + 256;
    for (const [label, value, note] of d.more) row(label, value, note);
    y += 6;
    para("Years to March, read from the prospectus by computer. Check the prospectus before you act on them.", 19);
  }

  y += 40;
  ctx.fillStyle = C.rule;
  ctx.fillRect(PAD, y, INNER, 2);
  y += 16;
  para("For information and study only, not investment advice or a recommendation to apply. LuxBoom is not registered with SEBI. Data may be delayed or wrong.", 19);
  ctx.textAlign = "left";
  return Math.ceil(y + 48);
}
