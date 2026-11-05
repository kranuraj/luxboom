import type { PerfCells, PerfFeed, PerfSegment, PerfStats } from "@/lib/performance";
import { PERF_COHORTS, PERF_HORIZONS } from "@/lib/performance";

// Demo build: made-up performance numbers (the same on every load) so the page can be seen without Supabase.

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const SPAN: Record<string, number> = { "1W": 1, "1M": 2.2, "3M": 4.5, "6M": 7, "1Y": 11, "2Y": 16 };

function stats(rand: () => number, edge: number, period: string, scale: number, market: number): PerfStats | null {
  const n = Math.round((40 + rand() * 900) * scale * (period === "1W" ? 0.08 : period === "1M" ? 0.25 : 1));
  if (n < 3) return null;
  const span = SPAN[period];
  const base = (0.4 + market * 0.8) * span;
  const median = +(base + edge * span + (rand() - 0.5) * span).toFixed(1);
  return {
    n,
    hit: Math.round(Math.min(85, Math.max(25, 52 + edge * 8 + market * 10 + (rand() - 0.5) * 8))),
    beat: Math.round(Math.min(80, Math.max(20, 48 + edge * 9 + (rand() - 0.5) * 8))),
    median,
    mean: +(median + rand() * span * 0.6).toFixed(1),
    nifty: +(base * 0.7).toFixed(1),
    base: +base.toFixed(1),
    baseHit: Math.round(50 + market * 9),
    gain: +(span * (2.5 + edge) + rand() * 2).toFixed(1),
    drop: +(-span * (1.8 - edge * 0.3) - rand() * 2).toFixed(1),
  };
}

function cells(rand: () => number, edge: number, scale: number): PerfCells {
  const make = (market: number, m: number) => ({
    since: Object.fromEntries(PERF_COHORTS.map((p) => [p, stats(rand, edge, p, scale * m, market)])),
    horizon: Object.fromEntries(PERF_HORIZONS.map((p) => [p, stats(rand, edge, p, scale * m, market)])),
  });
  return { all: make(0.3, 1), up: make(1, 0.5), mixed: make(0.2, 0.35), down: make(-1, 0.15) };
}

export function samplePerformance(): PerfFeed {
  const rand = seeded(42);
  const seg = (id: string, label: string, edge: number, scale = 1): PerfSegment => ({ id, label, cells: cells(rand, edge, scale) });
  const common = (k: number): PerfSegment[] => [
    seg("all", "All signals", 0, k),
    seg("stacked", "Stacked EMAs", 0.6, 0.45 * k),
    seg("rsi", "RSI 55+", 0.4, 0.5 * k),
    seg("fit", "LuxBoom fit 3+", 0.8, 0.2 * k),
    seg("stackedRsi", "Stacked + RSI 55+", 0.9, 0.3 * k),
    seg("rsHigh", "RS line new high", 1, 0.15 * k),
    seg("strong", "In a strong theme", 0.7, 0.08 * k),
    seg("fno", "FnO stocks", 0.2, 0.12 * k),
    seg("ipo", "IPOs (first year)", -0.2, 0.05 * k),
    seg("dark", "Dark dot (below zero)", -0.3, 0.4 * k),
  ];
  return {
    exchange: "NSE",
    updatedAt: new Date().toISOString(),
    asOf: new Date().toISOString().slice(0, 10),
    from: "2024-11-05",
    themeFrom: "2026-10-20",
    strategies: [
      { id: "dot", label: "Green Dot", segments: common(1) },
      {
        id: "breakout",
        label: "GD Breakout",
        segments: [
          ...common(0.6),
          seg("gapFast", "Breakout within 5 days of the dot", 0.5, 0.25),
          seg("gapMid", "Breakout 6–20 days after", 0.2, 0.2),
          seg("gapSlow", "Breakout 20+ days after", -0.2, 0.15),
        ],
      },
      {
        id: "themes",
        label: "Themes",
        segments: [
          seg("emerging", "Turned Emerging", 0.4, 0.01),
          seg("leading", "Turned Leading", 0.3, 0.01),
          seg("top5", "Entered the top 5", 0.5, 0.008),
          seg("jumper", "Rank jumper", 0.6, 0.005),
        ],
      },
    ],
  };
}
