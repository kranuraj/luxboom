// Hand-made cases for the rules with no scanner counterpart: red dots, signal lines, volume colours,
// A / Y / Q marks (LuxBoom) and LuxVol's colours and labels.
import { expect, test } from "@playwright/test";
import { luxboom } from "@/lib/chart/luxboom";
import { luxvol, volStats } from "@/lib/chart/luxvol";
import type { Candles } from "@/lib/chart/types";

function series(closes: number[], volumes?: number[], opens?: number[]): Candles {
  return {
    time: closes.map((_, i) => Date.UTC(2025, 0, 1) + i * 86_400_000),
    open: opens ?? closes.map((c, i) => (i ? closes[i - 1] : c)),
    high: closes.map((c) => c + 1),
    low: closes.map((c) => c - 1),
    close: closes,
    volume: volumes ?? closes.map(() => 1000),
  };
}

// A long fall, then a rise, then a fall: one Green Dot on the turn up, one Red Dot on the turn down.
const wave = [...Array(60)].map((_, i) => 200 - i).concat([...Array(40)].map((_, i) => 141 + i * 2), [...Array(40)].map((_, i) => 219 - i * 2));

test("red dots mirror green dots, and the signal lines sit on the latest dots", () => {
  const b = luxboom(series(wave));
  const greens = b.greenDot.flatMap((v, i) => (v ? [i] : []));
  const reds = b.redDot.flatMap((v, i) => (v ? [i] : []));
  expect(greens.length).toBe(1);
  expect(reds.length).toBe(1);
  expect(greens[0]).toBeGreaterThan(59);
  expect(reds[0]).toBeGreaterThan(99);
  expect(b.greenLine).toEqual({ index: greens[0], price: wave[greens[0]] + 1 });
  expect(b.redLine).toEqual({ index: reds[0], price: wave[reds[0]] - 1 });
  // Shade comes from the MACD's sign: the dot after a long fall is below zero (dark).
  expect(b.macd[greens[0]]).toBeLessThan(0);
});

test("a breakout needs a positive candle closing above the Green Dot's high, once per dot", () => {
  const b = luxboom(series(wave));
  const g = b.greenDot.indexOf(true);
  const hits = b.breakout.flatMap((v, i) => (v ? [i] : []));
  expect(hits.length).toBe(1);
  expect(hits[0]).toBeGreaterThan(g);
  expect(b.breakoutFrom[hits[0]]).toBe(g);
});

test("volume candle colours: high above 1.5x the 21-bar average, low below 0.5x", () => {
  const vols = [...Array(30)].map(() => 1000);
  vols[25] = 2000;
  vols[26] = 400;
  const c = series([...Array(30)].map((_, i) => 100 + i), vols);
  const b = luxboom(c);
  expect(b.volumeKey[19]).toBeNull();
  expect(b.volumeKey[24]).toBe("normUp");
  expect(b.volumeKey[25]).toBe("highUp");
  expect(b.volumeKey[26]).toBe("lowUp");
});

test("A / Y / Q: a quarter record is Q, a record over all loaded history after a quarter is A", () => {
  const vols = [...Array(100)].map((_, i) => 1000 + (i % 5));
  vols[80] = 5000;
  const b = luxboom(series([...Array(100)].map((_, i) => 100 + (i % 3)), vols));
  expect(b.ayq[80]).toBe("A");
  expect(b.ayq.filter((m) => m === "A").length).toBe(1);
});

test("LuxVol: pocket pivot, highest-volume labels and turnover stats", () => {
  const vols = [...Array(300)].map((_, i) => 1000 + (i % 7) * 10);
  vols[299] = 9000;
  const closes = [...Array(300)].map((_, i) => 100 + Math.sin(i / 5) * 5);
  const c = series(closes, vols);
  c.open[299] = closes[299] - 1; // green candle
  const v = luxvol(c);
  expect(v.high[299]).toBe("HVE");
  expect(v.color[299]).toBe("pocket");
  expect(v.pocketPivot[299]).toBe(true);
  expect(v.volumeBoom[299]).toBe(true);
  const s = volStats(c, c, v);
  expect(s.rvol).toBeGreaterThan(2.5);
  expect(s.turnoverCr).toBeGreaterThan(0);
});
